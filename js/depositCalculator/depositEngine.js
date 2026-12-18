import { currencyCode, depositConditions } from "./depositConditions.js";
import { readSchedule } from "../core/rateSchedule.js";

export function depositRows(response) {
    const data = response?.data ?? response;
    const rows = [data, data?.items, data?.data, data?.results, data?.records].find(Array.isArray);
    if (response?.isSuccess === false || !rows) throw new Error("Invalid deposit response");
    return rows;
}

function number(value) {
    if (value == null || String(value).trim() === "") return null;
    const n = Number(String(value).replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? n : null;
}

export function prepareDeposits(rows, now = new Date()) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const offers = new Map();
    for (const [index, row] of rows.entries()) {
        if (!row || row.isActive === false || String(row.isSightDeposit).toLowerCase() === "true")
            continue;
        const currency = currencyCode(row.currencyDescription ?? row.currency);
        const months = number(row.deadlineMonths ?? row.months);
        const rate = number(row.nominalInterestRate ?? row.interestRate);
        // Sporedi labels the deposit endpoint's "maxAmount" as minimum deposit.
        // The same property on loan records really is a maximum.
        const minimum = number(row.minAmount ?? row.minimumAmount ?? row.maxAmount ?? 0);
        if (
            !/^[A-Z]{3}$/.test(currency) ||
            !Number.isInteger(months) ||
            months < 1 ||
            rate === null ||
            minimum === null
        )
            continue;

        const original = String(row.additionalData ?? "").trim();
        const conditions = depositConditions(original, currency);
        const rateType = String(
            row.interesetRateTypeDescription ?? row.interestRateTypeDescription ?? ""
        ).trim();
        const schedule = readSchedule(original, rateType, rate);
        if (
            (conditions.starts && conditions.starts > today) ||
            (conditions.expires && conditions.expires < today)
        )
            continue;
        const id = String(row.depozitId ?? row.depositId ?? row.id ?? `row-${index}`);
        offers.set(id, {
            id,
            currency,
            months,
            rate,
            minimum,
            original,
            conditions,
            rateType,
            schedule,
            bank: String(row.bankDescription ?? row.bankName ?? row.bank ?? "").trim(),
            url: row.urlDeposit ?? row.url ?? row.link,
            updated: row.timestamp,
        });
    }
    return [...offers.values()];
}

export function depositTerms(deposits, currency) {
    const terms = deposits
        .filter((offer) => offer.currency === currency)
        .map((offer) => offer.months);
    return [...new Set(terms)].sort((a, b) => a - b);
}

function interest(amount, months, rate, elapsed, laterRate) {
    return (amount * (rate * elapsed + laterRate * (months - elapsed))) / 1200;
}

export function depositScenario(offer, input) {
    const { deposit, rate, net } = offer;
    const { schedule, conditions, months } = deposit;
    const { fixedMonths, nextRate, nextFixed, ambiguous } = schedule;
    if (
        ambiguous ||
        offer.flags.includes("checkTier") ||
        (conditions.stepped && !offer.hasStep) ||
        (conditions.bands.length && fixedMonths > 0 && fixedMonths < months)
    )
        return null;
    // A market rise cannot change a locked deposit. Model a separate deposit
    // at maturity for the same principal and duration, without reinvesting interest.
    const renewal = fixedMonths >= months;
    return {
        type: "deposit",
        rate,
        initial: net,
        fixedMonths,
        nextRate,
        nextFixed,
        renewal,
        project(points, elapsed = fixedMonths) {
            if (renewal) elapsed = 0;
            else if (fixedMonths !== 0 && fixedMonths !== null) elapsed = fixedMonths;
            if (
                !Number.isInteger(elapsed) ||
                elapsed < 0 ||
                elapsed >= months ||
                !Number.isFinite(points) ||
                points < 0
            )
                return null;
            const baseRate = renewal ? rate : (nextRate ?? rate);
            const newRate = baseRate + (nextFixed && !renewal ? 0 : points);
            const earnings = (laterRate) => {
                const gross = interest(input.amount, months, rate, elapsed, laterRate);
                return gross - gross * ((input.tax ?? 0) / 100);
            };
            const base = earnings(baseRate);
            const value = earnings(newRate);
            return {
                remaining: months - elapsed,
                baseRate,
                base,
                newRate,
                value,
                total: input.amount + value,
            };
        },
    };
}

function estimate(deposit, amount, tax) {
    const { months, conditions } = deposit;
    const matches = conditions.bands.filter((band) =>
        band.above !== undefined ? amount > band.above : amount >= band.min && amount <= band.max
    );
    const rate = matches.length === 1 ? matches[0].rate : deposit.rate;
    const flags = [...conditions.flags];
    const uncertainBand = conditions.bands.length > 0 && matches.length !== 1;
    const { fixedMonths, nextRate, nextFixed } = deposit.schedule;
    const hasStep =
        fixedMonths > 0 && fixedMonths < months && nextRate !== null && !conditions.bands.length;
    const fixed = hasStep ? nextFixed : /^(фиксна|fixed)$/i.test(deposit.rateType);
    if (!fixed) flags.unshift("variable");
    if (matches.length === 1) flags.unshift("tier");
    if (uncertainBand) flags.unshift("checkTier");

    // Compare a single initial deposit over its exact published term.
    // Interest paid during the term is included once, without reinvestment.
    const gross = hasStep
        ? interest(amount, months, rate, fixedMonths, nextRate)
        : interest(amount, months, rate, months, rate);
    const withheld = gross * (tax / 100);
    const net = gross - withheld;
    const conditional = !fixed || conditions.stepped || conditions.restricted || uncertainBand;
    return {
        deposit,
        flags,
        rate,
        gross,
        withheld,
        net,
        total: amount + net,
        conditional,
        hasStep,
    };
}

export function rankDeposits(deposits, input, sort = "earnings") {
    const { amount, months, currency, tax = 0, rateType, bank, early, topUp } = input;
    if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !Number.isInteger(months) ||
        months <= 0 ||
        !Number.isFinite(tax) ||
        tax < 0 ||
        tax > 100
    )
        return [];

    const ranked = [];
    for (const d of deposits) {
        if (
            d.currency !== currency ||
            d.months !== months ||
            amount < d.minimum ||
            (bank && d.bank !== bank) ||
            (rateType && d.rateType !== rateType) ||
            (early && !d.conditions.early) ||
            (topUp && !d.conditions.topUp)
        )
            continue;
        const offer = estimate(d, amount, tax);
        if (Number.isFinite(offer.total)) ranked.push(offer);
    }
    return ranked.sort((a, b) => {
        const priority =
            sort === "rate"
                ? b.rate - a.rate
                : sort === "minimum"
                  ? a.deposit.minimum - b.deposit.minimum
                  : Number(a.conditional) - Number(b.conditional);
        return (
            priority ||
            b.net - a.net ||
            b.rate - a.rate ||
            a.deposit.minimum - b.deposit.minimum ||
            a.deposit.bank.localeCompare(b.deposit.bank) ||
            a.deposit.id.localeCompare(b.deposit.id)
        );
    });
}
