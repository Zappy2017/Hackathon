// From a site page, run await import("./tests/loanCalculator.test.js") in the browser console.
// Or run node --experimental-default-type=module tests/loanCalculator.test.js
import { prepareLoans, payment, rankLoans, loanScenario } from "../js/loanCalculator/loanEngine.js";

function check(condition, message) {
    if (!condition) throw new Error(message);
}

function close(actual, expected) {
    check(
        Number.isFinite(actual) && Math.abs(actual - expected) < 0.005,
        `Expected ${expected}, got ${actual}`
    );
}

const base = {
    loanId: 1,
    loanTypeDescription: "Потрошувачки-ненаменски",
    bankDescription: "Bank",
    incomeTypeDescription: "Банката",
    isLoanSecured: false,
    foreignExchangeClause: false,
    currencyDescription: "МКД",
    maxAmount: 2000000,
    deadlineMonths: 95,
    interesetRateTypeDescription: "Фиксна",
    nominalInterestRate: 0,
    totalCostRate: 3,
};
const request = { amount: 24000, months: 24, currency: "MKD" };
const calculate = (rows, input = {}, sort) =>
    rankLoans(
        prepareLoans(rows.map((row, i) => ({ ...base, loanId: i + 1, ...row }))),
        { ...request, ...input },
        sort
    );

const fees = {
    additionalData:
        "Апликативен трошок 500 МКД, 450 МКД за проверка во МКБ. Месечен надомест 20 денари.",
};
const free = calculate([fees], { monthly: 10, upfront: 50 })[0];
close(free.initial, 1030);
close(free.totalFees, 1720);
close(free.total, 25720);
close(free.interest, 0);
close(payment(100000, 6, 360), 599.55);

const combined = {
    interesetRateTypeDescription: "Комбинирана",
    additionalData: "0% фиксна во првите 12 месеци, 12,00% променлива потоа.",
};
const reset = calculate([combined], { monthly: 10 })[0];
close(reset.balance, 12000);
close(reset.later, 1076.19);
close(reset.total, 25034.23);
check(reset.stressed > reset.later, "Stress test must apply to the second period");
check(!calculate([combined], { limit: 1020 }).length, "Budget applies after the rate change");
const indexed = {
    ...combined,
    additionalData: "0% фиксна во првите 12 месеци, потоа ЕУРИБОР + 2,5% променлива.",
};
check(calculate([indexed])[0].total === null, "An index margin is not the new rate");
close(calculate([indexed], { months: 12 })[0].total, request.amount);
check(
    calculate([{ ...combined, additionalData: "Потоа променлива 6%" }])[0].total === null,
    "A later rate with no change date cannot be priced"
);

const unchanged = { additionalData: "0% - фиксна непроменлива за цел период без грејс период." };
check(calculate([unchanged])[0].stressed === null, "Unchanged rate is fixed");
const floor = {
    ...combined,
    additionalData: "Првите 2 месеци фиксна, потоа минимум 5% променлива.",
};
check(calculate([floor])[0].total === null, "A minimum rate is not the actual reset rate");
const twoFixed = {
    additionalData: "0% фиксна во првите 12 месеци, односно 12% фиксна во остатокот.",
};
const step = calculate([twoFixed])[0];
check(step.stressed === null && step.coverage === 24, "Two fixed periods");
close(step.later, reset.later - 10);

const uncertain = [
    { additionalData: "Обезбеден со депозит од 103%." },
    { additionalData: "Со животно осигурување." },
    { additionalData: "Со или без животно осигурување. Задолжителна полиса од незгода." },
    { additionalData: "Провизија 2%." },
    { additionalData: "Monthly fee 2 EUR" },
    { additionalData: "Грејс период 2 месеци." },
    { additionalData: "Кредит наменет за вработени во банка." },
    { totalCostRate: null },
];
const standard = { nominalInterestRate: 6, additionalData: "Без животно осигурување." };
const ranking = calculate([...uncertain, standard]);
check(
    ranking.length === uncertain.length + 1 &&
        new Set(ranking.map((offer) => offer.loan.id)).size === ranking.length,
    "Every matching offer appears once"
);
check(
    ranking.filter((offer) => offer.review.length).length === uncertain.length,
    "Condition notes stay on each loan"
);
check(
    ranking[0].review.includes("eligibility"),
    "Eligibility notes do not exclude a comparable estimate"
);
check(
    ranking[1].review.includes("noCostRate"),
    "The total can be available when the cost rate is missing"
);
check(
    ranking[2].loan.nominalInterestRate === 6 && ranking[3].partial,
    "Comparable totals precede partial estimates"
);
check(ranking.at(-1).total === null, "Missing totals sort last");

const insured = {
    nominalInterestRate: 1,
    totalCostRate: 1.5,
    additionalData: "Со животно осигурување.",
};
const irregular = { additionalData: "Грејс период 2 месеци.", totalCostRate: null };
check(
    calculate([standard, insured], {}, "initial")[0].loan.id === "2",
    "Starting payments sort across all offers"
);
check(
    calculate([irregular, insured], {}, "initial")[1].initial === null,
    "Missing payments sort last"
);
check(
    calculate([standard, insured, irregular], {}, "cost")
        .map((o) => o.loan.id)
        .join() === "2,1,3",
    "Published rates sort across all offers with missing rates last"
);
const noPeriod = { ...combined, additionalData: "Потоа променлива 6%" };
check(
    calculate([noPeriod, insured], {}, "stable")[0].loan.id === "2",
    "Unknown fixed periods sort last"
);
const fallback = calculate([irregular, noPeriod]);
check(
    fallback.length === 2 && fallback[0].loan.id === "2",
    "Constant-rate examples precede special schedules"
);
close(fallback[0].nominalTotal, request.amount);
check(
    fallback[1].initial === null && fallback[1].nominalTotal === null,
    "No annuity estimate for a grace period"
);
check(reset.nominalTotal === null, "A known rate change uses the actual schedule");
check(
    calculate([indexed], { months: 12 })[0].nominalTotal === null,
    "No unknown rate within the requested term"
);

// The advertised rates deliberately put the loans in a different order from the cost rates.
const housing = {
    ...combined,
    loanTypeDescription: "Станбени",
    nominalInterestRate: 3.2,
    totalCostRate: 6,
    additionalData:
        "3,7% фиксна за првите пет години или 4,8% променлива. Апликативен трошок 500 МКД.",
};
const otherHousing = {
    ...housing,
    nominalInterestRate: 3.9,
    totalCostRate: 4.2,
    additionalData: "Фиксна камата за првите 120 м. или за првите 60 м. со животно осигурување.",
};
const homes = [housing, otherHousing];
const mortgage = { type: "Станбени", amount: 1000000, months: 60 };
const example = calculate(homes, { ...mortgage, upfront: 250, monthly: 20, income: 60000 })[0];
check(
    example.loan.id === "1" && example.review.includes("alternatives"),
    "Use the listed rate and keep the warning"
);
close(example.initial, 18077.71);
close(example.nominalTotal, 1085412.33);
close(example.totalFees, 1950);
close(example.interest, 83462.33);
close(example.share, example.initial / 600);
check(
    example.total === null && example.later === null && example.coverage === null,
    "No invented reset or fixed period"
);
check(
    calculate(homes, mortgage, "cost")[0].loan.id === "2",
    "Published cost rate remains a separate sort"
);
check(
    calculate(homes, { ...mortgage, limit: 18200 }).length === 1,
    "Apply budget to indicative payments"
);
check(
    calculate(homes, { amount: 24000, months: 60 })[0].loan.id === "2",
    "Loan amount changes the order with flat fees"
);
check(
    calculate(homes, { amount: 100000, months: 12 })[0].loan.id === "2" &&
        calculate(homes, { amount: 100000, months: 60 })[0].loan.id === "1",
    "Term changes the order with flat fees"
);
check(
    calculate([housing, insured, standard])
        .map((o) => o.loan.id)
        .join() === "3,2,1",
    "A rate assumption cannot outrank a known schedule by default"
);

const income = { additionalData: "Кредитна способност до 50% од месечните примања." };
check(!calculate([income], { income: 1900 }).length, "Explicit income cap");
check(calculate([income], { income: 2000 }).length === 1, "Income cap includes the boundary");
check(
    calculate(
        [
            { currencyDescription: "ЕУР" },
            { isActive: false },
            { deadlineMonths: 23 },
            { maxAmount: 23999 },
            { nominalInterestRate: null },
            { additionalData: "Промотивен период до 31.01.2020" },
            { incomeTypeDescription: "Друга банка" },
            { isLoanSecured: true },
            { foreignExchangeClause: true },
        ],
        { secured: "false", fx: "false", incomeType: "Банката" }
    ).length === 0,
    "Eligibility filters"
);
check(calculate([base], { months: 95 }).length === 1, "Exact monthly term");
check(!calculate([base], { months: 0 }).length, "Invalid terms");

const options = [
    combined,
    { nominalInterestRate: 3, totalCostRate: 4 },
    {
        nominalInterestRate: 2,
        totalCostRate: 5,
        interesetRateTypeDescription: "Варијабилна",
    },
];
const first = (sort) => calculate(options, {}, sort)[0].loan.id;
check(first("total") === "3", "Rank by repayment including rate changes");
check(first("stable") === "2", "Prefer longer fixed periods");
check(first("initial") === "1", "Rank by initial payment");
check(first("cost") === "1", "Rank by published cost rate");

// A published reset and a hypothetical shock are different changes.
const fiveYears = { ...request, amount: 1000000, months: 60, monthly: 20, upfront: 500 };
const [quoted] = calculate(
    [
        {
            ...combined,
            nominalInterestRate: 4.8,
            additionalData:
                "6,30% променлива каматна стапка по истекот на периодот со фиксна камата (2 год.)",
        },
    ],
    fiveYears
);
const quotedScenario = loanScenario(quoted, fiveYears);
const raised = quotedScenario.project(2);
check(raised.remaining === 36, "Only the months after the reset are repriced");
close(raised.balance, 628480.515361);
close(raised.base, 19205.14103 + 20);
close(raised.value, 19781.39014 + 20);
close(raised.extra, (raised.value - raised.base) * 36);
close(quotedScenario.project(0).value, quoted.later);
close(raised.value, quoted.stressed);
close(quotedScenario.project(1, 12).balance, raised.balance);
check(loanScenario(calculate([unchanged])[0], request).project(2) === null, "No reset while fixed");
close(loanScenario(step, request).project(2).value, step.later);
check(loanScenario(fallback[1], request) === null, "No invented payment for grace periods");
check(
    loanScenario(calculate([housing])[0], request) === null,
    "No guessed schedule for alternatives"
);
const variableExample = loanScenario(
    calculate([{ interesetRateTypeDescription: "Варијабилна" }])[0],
    request
);
close(variableExample.project(2, 12).balance, 12000);
close(variableExample.project(2, 12).value, payment(12000, 2, 12));
check(
    variableExample.project(2, 24) === null && variableExample.project(2, -1) === null,
    "Invalid change month"
);
const [increment] = calculate([
    {
        ...combined,
        nominalInterestRate: 3,
        additionalData:
            "3% фиксна за првите 12 месеци, потоа каматата се зголемува за 1,5 процентни поени.",
    },
]);
close(increment.loan.conditions.nextRate, 4.5);
close(loanScenario(increment, request).project(2).newRate, 6.5);
const [indexedTest] = calculate([indexed]);
check(
    indexedTest.later === null && loanScenario(indexedTest, request).nextRate === null,
    "Index markup is not a reset rate"
);
const [missingTime] = calculate([{ ...combined, additionalData: "Потоа променлива 5,65%" }]);
const untimed = loanScenario(missingTime, request);
check(untimed.project(2) === null, "Require a change month when the fixed period is unknown");
close(untimed.project(2, 12).newRate, 7.65);
const [secondFixed] = calculate([
    { ...combined, additionalData: "Fixed for the first year, then 5% fixed." },
]);
close(loanScenario(secondFixed, request).project(2).newRate, 5);
const [promoReset] = calculate(
    [
        {
            ...combined,
            nominalInterestRate: 3.3,
            deadlineMonths: 240,
            additionalData:
                "До 28.02.2027 година 3,30% фиксна во првите 5 години, 5,796% (6м ЕУРИБОР + 3,20 процентни поени, не пониска од 4,70%) годишна, променлива по истекот на првите 5 години.",
        },
    ],
    { months: 120 }
);
close(promoReset.loan.conditions.nextRate, 5.796);
check(
    calculate([{ ...fees }, { nominalInterestRate: 2 }])[0].loan.id === "2",
    "Fees affect ranking"
);
