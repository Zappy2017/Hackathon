import { language, t } from "../core/i18n.js";
import { formatAmount, formatMonths } from "../core/formatting.js";

// Deposit comparison messages that aren't in the shared dictionaries.
const labels = {
    mk: {
        label: "ДЕПОЗИТИ / СПОРЕДБА",
        intro: "Споредете ги каматните стапки, роковите и минималните износи на два депозита.",
        select: "Изберете два депозита",
        instructions: "Изберете два различни депозита од табелата за да ги споредите.",
        same: "Двапати е избран истиот депозит",
        missing: "Еден или двата избрани депозита не беа пронајдени.",
        empty: "Нема достапни депозити.",
        terms: "Услови на депозитот",
        higher: (bank) => `Повисока стапка кај ${bank}`,
        details: (bank) => `Повеќе информации за депозитот од ${bank}`,
        disclaimer:
            "Податоците се од Народната банка. Каматните стапки и условите може да се променат. Проверете ги условите за депозитот кај банката.",
    },
    en: {
        label: "DEPOSITS / COMPARISON",
        intro: "Compare the interest rates, terms and minimum amounts of two deposits.",
        select: "Select two deposits",
        instructions: "Choose two different deposits from the table to compare them.",
        same: "You selected the same deposit twice",
        missing: "One or both of the selected deposits could not be found.",
        empty: "No deposits available.",
        terms: "Deposit terms",
        higher: (bank) => `Higher rate at ${bank}`,
        details: (bank) => `More about the deposit from ${bank}`,
        disclaimer:
            "The data comes from the National Bank. Rates and terms may change. Confirm the deposit terms with the bank.",
    },
    sq: {
        label: "DEPOZITAT / KRAHASIMI",
        intro: "Krahasoni normat e interesit, afatet dhe shumat minimale të dy depozitave.",
        select: "Zgjidhni dy depozita",
        instructions: "Zgjidhni dy depozita të ndryshme nga tabela për t’i krahasuar.",
        same: "Keni zgjedhur të njëjtën depozitë dy herë",
        missing: "Njëra ose të dyja depozitat e zgjedhura nuk u gjetën.",
        empty: "Nuk ka depozita të disponueshme.",
        terms: "Kushtet e depozitës",
        higher: (bank) => `Normë më e lartë te ${bank}`,
        details: (bank) => `Më shumë për depozitën nga ${bank}`,
        disclaimer:
            "Të dhënat janë marrë nga Banka Popullore. Normat e interesit dhe kushtet mund të ndryshojnë. Verifikoni kushtet e depozitës me bankën.",
    },
};

export function depositLabels() {
    return labels[language];
}

export function depositTerm(deposit) {
    return deposit.isSightDeposit ? t("bank.sightDeposit") : formatMonths(deposit.deadlineMonths);
}

export function depositMinimum(deposit) {
    // The deposit endpoint calls the minimum opening balance maxAmount.
    const amount = deposit.minAmount ?? deposit.minimumAmount ?? deposit.maxAmount;
    return formatAmount(amount, deposit.currencyDescription);
}
