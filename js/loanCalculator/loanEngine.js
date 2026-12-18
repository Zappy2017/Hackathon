import { parseConditions } from "./loanConditions.js";

const codes = { МКД: "MKD", ЕУР: "EUR", УСД: "USD" };

function number(value) {
    if (value == null || String(value).trim() === "") return null;
    const parsed = Number(String(value).replace(",", "."));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

// Normalize each response once. Slider changes only recalculate the matching offers.
export function prepareLoans(rows) {
    const loans = [];
    for (const row of rows) {
        if (row?.loanId == null || row.isActive === false) continue;
        const code = String(row.currencyDescription ?? "")
            .trim()
            .toUpperCase();
        const loan = {
            ...row,
            id: String(row.loanId),
            currency: codes[code] ?? code,
            loanTypeDescription: String(row.loanTypeDescription ?? ""),
            additionalData: String(row.additionalData ?? ""),
            interesetRateTypeDescription: String(
                row.interesetRateTypeDescription ?? row.interestRateTypeDescription ?? ""
            ),
            maxAmount: number(row.maxAmount),
            deadlineMonths: number(row.deadlineMonths),
            nominalInterestRate: number(row.nominalInterestRate),
            totalCostRate: number(row.totalCostRate),
        };
        if (
            !/^[A-Z]{3}$/.test(loan.currency) ||
            !loan.maxAmount ||
            !loan.deadlineMonths ||
            loan.nominalInterestRate === null
        )
            continue;
        loan.conditions = parseConditions(loan);
        loans.push(loan);
    }
    return loans;
}

export function payment(principal, annualRate, months) {
    if (annualRate === 0) return principal / months;
    const rate = annualRate / 1200;
    return (principal * rate) / -Math.expm1(-months * Math.log1p(rate));
}

// Only the principal-and-interest portion amortizes the debt. Monthly fees
// stay outside the balance and are added back to the new installment.
function remainingBalance(amount, rate, months, elapsed) {
    if (!elapsed) return amount;
    return payment(amount, rate, months) / payment(1, rate, months - elapsed);
}

export function loanScenario(offer, input) {
    const { loan, initial } = offer;
    const { fixedMonths, nextRate, nextFixed, fees, irregular, ambiguous } = loan.conditions;
    if (irregular || ambiguous) return null;
    const { months, amount } = input;
    const rate = loan.nominalInterestRate;
    const recurring = fees.monthly + (input.monthly ?? 0);
    return {
        type: "loan",
        rate,
        initial,
        fixedMonths,
        nextRate,
        nextFixed,
        project(points, elapsed = fixedMonths) {
            if (fixedMonths !== 0 && fixedMonths !== null) elapsed = fixedMonths;
            if (
                !Number.isInteger(elapsed) ||
                elapsed < 0 ||
                elapsed >= months ||
                !Number.isFinite(points) ||
                points < 0
            )
                return null;
            const balance = remainingBalance(amount, rate, months, elapsed);
            const remaining = months - elapsed;
            const baseRate = nextRate ?? rate;
            const base = payment(balance, baseRate, remaining) + recurring;
            const newRate = baseRate + (nextFixed ? 0 : points);
            const value = payment(balance, newRate, remaining) + recurring;
            return {
                balance,
                remaining,
                baseRate,
                base,
                newRate,
                value,
                extra: (value - base) * remaining,
            };
        },
    };
}

// Re-amortize the outstanding balance when the introductory period ends.
// Never use the published total cost rate as an interest rate.
export function estimate(loan, input) {
    const { amount, months, upfront = 0, monthly = 0, income = 0 } = input;
    const { conditions, nominalInterestRate: rate } = loan;
    const { fees, fixedMonths, nextRate, nextFixed, irregular, ambiguous } = conditions;
    const review = [...conditions.review];
    if (loan.totalCostRate === null) review.push("noCostRate");
    const recurring = fees.monthly + monthly;
    // The published nominal rate can illustrate a regular first installment
    // even when the bank lists several rate options. Special schedules cannot.
    const initial = irregular ? null : payment(amount, rate, months) + recurring;
    const fixed = Math.min(fixedMonths ?? 0, months);
    const changes = fixed > 0 && fixed < months;
    const unknown = fixedMonths === null || (changes && nextRate === null);
    if (unknown && !ambiguous) review.unshift("unknownReset");

    let later = null;
    let balance = null;
    let stressed = null;
    if (changes && !irregular && !ambiguous) {
        balance = remainingBalance(amount, rate, months, fixed);
        if (nextRate !== null) {
            later = payment(balance, nextRate, months - fixed) + recurring;
            if (!nextFixed) stressed = payment(balance, nextRate + 2, months - fixed) + recurring;
        }
    } else if (!fixed && !unknown && !irregular && !ambiguous) {
        stressed = payment(amount, rate + 2, months) + recurring;
    }

    const oneTime = fees.upfront + upfront;
    const totalFees = oneTime + recurring * months;
    const total =
        initial === null || ambiguous || unknown
            ? null
            : (changes ? initial * fixed + later * (months - fixed) : initial * months) + oneTime;
    // Keep a constant-rate illustration separate from the bank's rate schedule.
    // Never treat an index margin or a rate floor as the next interest rate.
    const nominalTotal = total === null && initial !== null ? initial * months + oneTime : null;
    const estimateTotal = total ?? nominalTotal;
    const peak = initial === null ? null : Math.max(initial, later ?? 0);
    const share = income && peak !== null ? (peak * 100) / income : null;
    const flags = [...conditions.flags];
    if (loan.foreignExchangeClause === true) flags.unshift("fx");
    if (stressed !== null) flags.unshift("variable");
    if (later !== null) flags.unshift("rateChange");
    if (conditions.incomeLimit) flags.push("incomeLimit");
    const coverage = ambiguous || fixedMonths === null ? null : nextFixed ? months : fixed;
    // Repayment alone omits pledged cash and costs the bank hasn't priced.
    const partial =
        total !== null &&
        (fees.unclear || review.includes("insurance") || review.includes("deposit"));
    return {
        loan,
        review,
        flags,
        initial,
        fixed,
        later,
        balance,
        peak,
        share,
        coverage,
        total,
        nominalTotal,
        partial,
        totalFees,
        stressed,
        interest: estimateTotal === null ? null : Math.max(0, estimateTotal - amount - totalFees),
    };
}

function matches(loan, input) {
    const { conditions, currency, loanTypeDescription, maxAmount, deadlineMonths } = loan;
    return (
        currency === input.currency &&
        maxAmount >= input.amount &&
        deadlineMonths >= input.months &&
        (!input.type || loanTypeDescription === input.type) &&
        (!input.rateType || loan.interesetRateTypeDescription === input.rateType) &&
        (!input.incomeType || loan.incomeTypeDescription === input.incomeType) &&
        (!input.secured || String(loan.isLoanSecured) === input.secured) &&
        (!input.fx || String(loan.foreignExchangeClause) === input.fx) &&
        (!conditions.validUntil || conditions.validUntil >= new Date().setHours(0, 0, 0, 0))
    );
}

// Missing amounts, rates and fixed periods must never sort as zero.
function compareValues(a, b, descending = false) {
    if (a === b) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return descending ? b - a : a - b;
}

export function rankLoans(loans, input, sort = "total") {
    const ranked = [];
    if (
        !Number.isFinite(input.amount) ||
        input.amount <= 0 ||
        !Number.isInteger(input.months) ||
        input.months <= 0
    ) {
        return ranked;
    }
    for (const loan of loans) {
        if (!matches(loan, input)) continue;
        const offer = estimate(loan, input);
        if (input.limit && (offer.peak === null || offer.peak > input.limit)) continue;
        if (
            loan.conditions.incomeLimit &&
            offer.share !== null &&
            offer.share > loan.conditions.incomeLimit
        )
            continue;
        ranked.push(offer);
    }

    return ranked.sort((a, b) => {
        const priority =
            sort === "initial"
                ? compareValues(a.initial, b.initial)
                : sort === "stable"
                  ? compareValues(a.coverage, b.coverage, true)
                  : sort === "cost"
                    ? compareValues(a.loan.totalCostRate, b.loan.totalCostRate)
                    : 0;

        // Compare known schedules first, then partial costs, then constant-rate
        // illustrations. Offers with no regular payment stay last on total sort.
        return (
            priority ||
            compareValues(a.partial ? null : a.total, b.partial ? null : b.total) ||
            compareValues(a.total, b.total) ||
            compareValues(a.nominalTotal, b.nominalTotal) ||
            a.loan.id.localeCompare(b.loan.id)
        );
    });
}
