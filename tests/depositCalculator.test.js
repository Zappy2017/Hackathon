// From a site page, run await import("./tests/depositCalculator.test.js") in the browser console.
// Or run node --experimental-default-type=module tests/depositCalculator.test.js
import {
    depositRows,
    depositTerms,
    prepareDeposits,
    rankDeposits,
    depositScenario,
} from "../js/depositCalculator/depositEngine.js";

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
    bankDescription: "Test Bank",
    currencyDescription: "МКД",
    maxAmount: 1000,
    deadlineMonths: 12,
    nominalInterestRate: 3,
    interesetRateTypeDescription: "Фиксна",
};
const input = { amount: 100000, months: 12, currency: "MKD", tax: 10 };
const prepare = (items) =>
    prepareDeposits(
        items.map((item, i) => ({ ...base, depozitId: i + 1, ...item })),
        new Date(2026, 11, 17)
    );
const calculate = (items, params = {}, sort) =>
    rankDeposits(prepare(items), { ...input, ...params }, sort);

check(depositRows([base])[0] === base, "Plain array");
check(depositRows({ data: { items: [base] } })[0] === base, "Wrapped data");
for (const response of [{ isSuccess: false, data: [] }, null, { data: {} }]) {
    let rejected = false;
    try {
        depositRows(response);
    } catch {
        rejected = true;
    }
    check(rejected, "An invalid response must allow retry");
}

const [offer] = calculate([base]);
close(offer.gross, 3000);
close(offer.withheld, 300);
close(offer.net, 2700);
close(offer.total, 102700);
close(
    calculate([{ nominalInterestRate: "2,50", deadlineMonths: 6 }], { months: 6, tax: 0 })[0].net,
    1250
);
close(calculate([{ nominalInterestRate: 0 }])[0].total, input.amount);
close(calculate([base], { tax: 100 })[0].net, 0);
for (const invalid of [
    { amount: 0 },
    { amount: NaN },
    { months: 0 },
    { tax: -1 },
    { tax: 101 },
    { tax: NaN },
]) {
    check(!calculate([base], invalid).length, "Invalid inputs");
}

// The public deposit table displays maxAmount as the minimum opening balance.
check(!calculate([base], { amount: 999 }).length, "Below minimum");
check(calculate([base], { amount: 1000 }).length === 1, "Exact minimum");
check(
    !calculate([
        { isActive: false },
        { isSightDeposit: true },
        { deadlineMonths: 0 },
        { deadlineMonths: 6 },
        { maxAmount: 100001 },
        { nominalInterestRate: null },
        { nominalInterestRate: -1 },
        { currencyDescription: "ЕУР" },
        { currencyDescription: "УСД" },
    ]).length,
    "Exact term and currency, usable rates, term deposits only"
);
const terms = prepare([
    base,
    { deadlineMonths: 3 },
    { deadlineMonths: 6, currencyDescription: "ЕУР" },
    base,
]);
check(
    depositTerms(terms, "MKD").join() === "3,12" && depositTerms(terms, "EUR").join() === "6",
    "Available terms by currency"
);

const promo = (date) => ({ additionalData: `Промотивен период до ${date}` });
check(
    calculate([
        promo("16.12.2026"),
        promo("17.12.2026"),
        { additionalData: "Со важност од 18.12.2026" },
    ]).length === 1,
    "Promotions include the last valid day and exclude future or expired offers"
);
const tiered = {
    additionalData:
        "30.000 до 300.000 МКД-0,70% / 300.001 до 900.000 МКД-0,80% / над 900.000 МКД-0,90%",
};
close(calculate([tiered], { amount: 300000 })[0].rate, 0.7);
close(calculate([tiered], { amount: 300001 })[0].rate, 0.8);
close(calculate([tiered], { amount: 900001 })[0].rate, 0.9);
const unclear = calculate(
    [{ additionalData: "30.000 до 300.000 МКД-0,70% / над 900.0001 МКД-2%" }],
    { amount: 1000000 }
)[0];
check(
    unclear.rate === base.nominalInterestRate && unclear.flags.includes("checkTier"),
    "Do not guess a malformed band"
);
const alternatives = { additionalData: "Други понуди за 1.000.000 денари од 3% до 5%." };
close(calculate([alternatives])[0].rate, 3);

const [bonus] = calculate([{ additionalData: "Фиксен додаток за 1. год.: 0,10%" }]);
check(
    bonus.conditional && bonus.flags.includes("bonus") && bonus.rate === base.nominalInterestRate,
    "Do not double-count a possible bonus"
);
const [stepped] = calculate([
    { additionalData: "Скалеста, месечно прогресивна камата од 0,05% до 4,50%" },
]);
check(
    stepped.conditional &&
        stepped.flags.includes("stepped") &&
        stepped.rate === base.nominalInterestRate,
    "Use the published rate for stepped illustrations"
);

const fixed = { nominalInterestRate: 4, maxAmount: 2000 };
const variable = { nominalInterestRate: 6, interesetRateTypeDescription: "Варијабилна" };
const child = { nominalInterestRate: 5, additionalData: "Детско штедење" };
const choices = [base, fixed, variable, child];
const ids = (sort) =>
    calculate(choices, {}, sort)
        .map((o) => o.deposit.id)
        .join();
check(
    ids("earnings") === "2,1,3,4",
    "Standard estimates first, then conditional offers by net earnings"
);
check(ids("rate") === "3,4,2,1", "Rate sort applies to the whole ranking");
check(ids("minimum") === "3,4,1,2", "Minimum opening amount in ascending order");
check(calculate(choices, { rateType: "Варијабилна" }).length === 1, "Interest type filter");
check(!calculate(choices, { bank: "Other bank" }).length, "Bank filter");
const flexible = {
    additionalData: "Можност за предвремено разорочување, без можност за дополнителни уплати",
};
const topUp = {
    additionalData: "Нема можност за предвремено разорочување, можност за дополнителни уплати",
};
check(
    calculate([base, flexible, topUp], { early: true })
        .map((o) => o.deposit.id)
        .join() === "2",
    "Early withdrawal filter"
);
check(
    calculate([base, flexible, topUp], { topUp: true })
        .map((o) => o.deposit.id)
        .join() === "3",
    "Additional payment filter"
);

const renewal = depositScenario(offer, input);
check(renewal.renewal, "A fixed deposit only changes on a new placement");
close(renewal.project(2).value, 4500);
close(offer.net, 2700);
const [floating] = calculate([{ interesetRateTypeDescription: "Варијабилна" }]);
const midterm = depositScenario(floating, input).project(2, 6);
close(midterm.value, 3600);
close(midterm.total, 103600);
check(midterm.remaining === 6, "Deposit rate increase applies only to remaining months");
const [twoRates] = calculate([
    {
        interesetRateTypeDescription: "Комбинирана",
        additionalData: "3% фиксна првите 6 месеци, потоа 4% променлива каматна стапка.",
    },
]);
close(twoRates.gross, 3500);
close(twoRates.net, 3150);
close(depositScenario(twoRates, input).project(2).value, 4050);
close(depositScenario(twoRates, input).project(0).value, twoRates.net);
const [fixedStep] = calculate([{ additionalData: "3% fixed for 6 months, then 5% fixed." }]);
close(fixedStep.net, 3600);
close(depositScenario(fixedStep, input).project(2).value, 3600);
close(depositScenario(calculate([tiered])[0], input).project(2).value, 2430);
check(depositScenario(stepped, input) === null, "Do not invent monthly rates from a range");
check(depositScenario(floating, input).project(2, 12) === null, "No changes past maturity");
const [unknownTime] = calculate([
    { interesetRateTypeDescription: "Комбинирана", additionalData: "Потоа променлива 4%" },
]);
const assumed = depositScenario(unknownTime, input);
check(assumed.project(2) === null, "Do not guess a reset date for a deposit");
close(assumed.project(2, 6).base, 3150);
close(assumed.project(2, 6).value, 4050);
