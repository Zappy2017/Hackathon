import { getLoans } from "../api.js";
import { categoryLabel, getLocale, onLanguageChange, t } from "../core/i18n.js";
import {
    formatAmount,
    formatCount,
    formatMonths,
    formatPercentage,
} from "../core/formatting.js";

const form = document.getElementById("loan-form");
const amountInput = document.getElementById("loan-amount");
const yearsInput = document.getElementById("loan-years");
const upfrontFeeInput = document.getElementById("loan-upfront-fee");
const monthlyFeeInput = document.getElementById("loan-monthly-fee");
const offerSelect = document.getElementById("loan-offer");
const offerCount = document.getElementById("loan-offer-count");
const offerDetails = document.getElementById("loan-offer-details");
const apiStatus = document.getElementById("loan-api-status");
const retryButton = document.getElementById("loan-api-retry");
const error = document.getElementById("loan-error");
const amountRange = document.getElementById("loan-amount-range");
const yearsRange = document.getElementById("loan-years-range");

let loans = [];
let eligibleLoans = [];
let loanStatus = "loading";

const formatMoney = (value) => formatAmount(value, t("common.mkd"), 2);

function renderRangeLimits() {
    document.getElementById("loan-min-amount").textContent = formatAmount(amountRange.min, t("common.mkd"));
    document.getElementById("loan-max-amount").textContent = formatAmount(amountRange.max, t("common.mkd"));
}

function readNumber(input) {
    return input.value === "" ? NaN : Number(input.value);
}

function clearResults() {
    [
        "loan-monthly-payment",
        "loan-monthly-total",
        "loan-selected-rate",
        "loan-total-interest",
        "loan-total-fees",
        "loan-total-repayment",
    ].forEach((id) => {
        document.getElementById(id).textContent = "—";
    });
}

function isValidAmountAndTerm() {
    const principal = readNumber(amountInput);
    const years = readNumber(yearsInput);

    return (
        Number.isFinite(principal) &&
        principal >= 10000 &&
        principal <= 10000000 &&
        Number.isInteger(years) &&
        years >= 1 &&
        years <= 30
    );
}

function isValidFee(input, maximum) {
    const value = readNumber(input);
    return Number.isFinite(value) && value >= 0 && value <= maximum;
}

function showOfferDetails(loan) {
    offerDetails.replaceChildren();

    const term = document.createElement("span");
    const totalCost = Number(loan.totalCostRate);
    term.textContent = t("calculator.details", {
        rate: formatPercentage(loan.nominalInterestRate),
        amount: formatMoney(loan.maxAmount),
        term: formatMonths(loan.deadlineMonths),
    });
    if (Number.isFinite(totalCost)) {
        term.textContent += " · " + t("calculator.totalCost", { rate: formatPercentage(totalCost) });
    }
    offerDetails.append(term);

    if (typeof loan.urlLoan === "string") {
        try {
            const url = new URL(loan.urlLoan);
            if (url.protocol === "https:") {
                const link = document.createElement("a");
                link.href = url.href;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.textContent = t("calculator.more");
                offerDetails.append(document.createElement("br"), link);
            }
        } catch {
            // An invalid source URL does not prevent the estimate from working.
        }
    }
}

function calculate() {
    const principal = readNumber(amountInput);
    const loanYears = readNumber(yearsInput);
    const initialFee = readNumber(upfrontFeeInput);
    const recurringFee = readNumber(monthlyFeeInput);
    const selectedLoan = eligibleLoans.find((loan) => loan.id === offerSelect.value);
    const valid =
        isValidAmountAndTerm() &&
        isValidFee(upfrontFeeInput, 1000000) &&
        isValidFee(monthlyFeeInput, 100000);

    if (!valid) {
        error.textContent = t("calculator.invalid");
        clearResults();
        return;
    }

    error.textContent = "";
    if (!selectedLoan) {
        clearResults();
        return;
    }

    const months = loanYears * 12;
    const monthlyRate = selectedLoan.nominalInterestRate / 1200;
    const payment =
        monthlyRate === 0
            ? principal / months
            : (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));
    const interest = Math.max(0, payment * months - principal);
    const fees = initialFee + recurringFee * months;

    document.getElementById("loan-monthly-payment").textContent = formatMoney(payment);
    document.getElementById("loan-monthly-total").textContent =
        formatMoney(payment + recurringFee);
    document.getElementById("loan-selected-rate").textContent = formatPercentage(
        selectedLoan.nominalInterestRate,
    );
    document.getElementById("loan-total-interest").textContent = formatMoney(interest);
    document.getElementById("loan-total-fees").textContent = formatMoney(fees);
    document.getElementById("loan-total-repayment").textContent = formatMoney(
        principal + interest + fees,
    );
}

function updateOffers() {
    const previousSelection = offerSelect.value;
    offerSelect.replaceChildren();
    eligibleLoans = [];

    function showStatus(optionKey, statusKey) {
        offerSelect.disabled = true;
        offerCount.textContent = "";
        offerDetails.textContent = "";
        apiStatus.textContent = t(statusKey);
        offerSelect.append(new Option(t(optionKey), ""));
        calculate();
    }

    if (loanStatus === "loading") {
        return showStatus("calculator.loading", "calculator.loadingStatus");
    }
    if (loanStatus === "error") {
        return showStatus("calculator.unavailable", "calculator.error");
    }
    if (!isValidAmountAndTerm()) {
        return showStatus("calculator.invalidTerm", "calculator.invalidStatus");
    }

    const principal = readNumber(amountInput);
    const months = readNumber(yearsInput) * 12;
    eligibleLoans = loans
        .filter((loan) => loan.maxAmount >= principal && loan.deadlineMonths >= months)
        .sort(
            (first, second) =>
                first.nominalInterestRate - second.nominalInterestRate ||
                first.bankDescription.localeCompare(second.bankDescription, getLocale()),
        );

    if (eligibleLoans.length === 0) {
        return showStatus("calculator.noMatch", "calculator.noMatchStatus");
    }

    eligibleLoans.forEach((loan) => {
        const option = document.createElement("option");
        option.value = loan.id;
        option.textContent =
            `${loan.bankDescription || t("common.bank")} — ` +
            `${categoryLabel(loan.loanTypeDescription) || t("common.loan")} — ` +
            `${formatPercentage(loan.nominalInterestRate)}`;
        offerSelect.append(option);
    });

    const selectedLoan =
        eligibleLoans.find((loan) => loan.id === previousSelection) || eligibleLoans[0];
    offerSelect.value = selectedLoan.id;
    offerSelect.disabled = false;
    offerCount.textContent = formatCount("calculator.count", eligibleLoans.length);
    apiStatus.textContent = t("calculator.source");
    showOfferDetails(selectedLoan);
    calculate();
}

function normalizeLoan(loan) {
    if (!loan || typeof loan !== "object") {
        return null;
    }

    const currency =
        typeof loan.currencyDescription === "string"
            ? loan.currencyDescription.trim().toLocaleLowerCase()
            : "";
    const toNumber = (value) =>
        value === null || value === undefined || value === "" ? NaN : Number(value);
    const maxAmount = toNumber(loan.maxAmount);
    const deadlineMonths = toNumber(loan.deadlineMonths);
    const nominalInterestRate = toNumber(loan.nominalInterestRate);

    if (
        !["мкд", "mkd"].includes(currency) ||
        loan.loanId === undefined ||
        !Number.isFinite(maxAmount) ||
        maxAmount <= 0 ||
        !Number.isFinite(deadlineMonths) ||
        deadlineMonths <= 0 ||
        !Number.isFinite(nominalInterestRate) ||
        nominalInterestRate < 0
    ) {
        return null;
    }

    return {
        id: String(loan.loanId),
        bankDescription: String(loan.bankDescription ?? ""),
        loanTypeDescription: String(loan.loanTypeDescription ?? ""),
        maxAmount,
        deadlineMonths,
        nominalInterestRate,
        totalCostRate: toNumber(loan.totalCostRate),
        urlLoan: loan.urlLoan,
    };
}

async function loadLoans() {
    loanStatus = "loading";
    loans = [];
    retryButton.hidden = true;
    updateOffers();

    try {
        const response = await getLoans();
        if (response?.isSuccess !== true || !Array.isArray(response.data)) {
            throw new Error("The loan API returned an invalid response.");
        }

        loans = response.data.map(normalizeLoan).filter(Boolean);
        if (loans.length === 0) {
            throw new Error("The loan API returned no usable MKD loan offers.");
        }

        loanStatus = "ready";
        updateOffers();
    } catch (loadError) {
        console.error("Could not load loan offers:", loadError);
        loanStatus = "error";
        updateOffers();
        retryButton.hidden = false;
    }
}

[[amountInput, amountRange], [yearsInput, yearsRange]].forEach(([input, range]) => {
    input.addEventListener("input", () => {
        if (input.value !== "") {
            range.value = input.value;
        }
        updateOffers();
    });
    range.addEventListener("input", () => {
        input.value = range.value;
        updateOffers();
    });
});

[upfrontFeeInput, monthlyFeeInput].forEach((input) =>
    input.addEventListener("input", calculate),
);
offerSelect.addEventListener("change", () => {
    const selectedLoan = eligibleLoans.find((loan) => loan.id === offerSelect.value);
    if (selectedLoan) {
        showOfferDetails(selectedLoan);
    }
    calculate();
});
retryButton.addEventListener("click", loadLoans);
form.addEventListener("submit", (event) => event.preventDefault());

onLanguageChange(() => {
    renderRangeLimits();
    updateOffers();
});
renderRangeLimits();
loadLoans();
