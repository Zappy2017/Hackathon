import { getLoans } from "../api.js";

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
const money = new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});
const percent = new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: 2,
});

let loans = [];
let eligibleLoans = [];
let loansLoaded = false;

const formatMoney = (value) => `${money.format(value)} ден.`;
const formatPercent = (value) => `${percent.format(value)}%`;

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
    term.textContent =
        `Номинална камата: ${formatPercent(loan.nominalInterestRate)}. ` +
        `Максимум: ${formatMoney(loan.maxAmount)}; рок: ${loan.deadlineMonths} месеци` +
        (Number.isFinite(totalCost)
            ? `; вкупна стапка на трошоци: ${formatPercent(totalCost)}.`
            : ".");
    offerDetails.append(term);

    if (typeof loan.urlLoan === "string") {
        try {
            const url = new URL(loan.urlLoan);
            if (url.protocol === "https:") {
                const link = document.createElement("a");
                link.href = url.href;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.textContent = "Повеќе за понудата";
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
        error.textContent = "Проверете ги внесените вредности и дозволените опсези.";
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
    document.getElementById("loan-selected-rate").textContent = formatPercent(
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

    if (!loansLoaded) {
        calculate();
        return;
    }

    if (!isValidAmountAndTerm()) {
        offerSelect.disabled = true;
        offerCount.textContent = "";
        offerDetails.textContent = "";
        apiStatus.textContent = "Внесете валиден износ и период за да ги видите понудите.";
        const option = document.createElement("option");
        option.value = "";
        option.textContent = "Внесете валиден износ и период";
        offerSelect.append(option);
        calculate();
        return;
    }

    const principal = readNumber(amountInput);
    const months = readNumber(yearsInput) * 12;
    eligibleLoans = loans
        .filter((loan) => loan.maxAmount >= principal && loan.deadlineMonths >= months)
        .sort(
            (first, second) =>
                first.nominalInterestRate - second.nominalInterestRate ||
                first.bankDescription.localeCompare(second.bankDescription),
        );

    if (eligibleLoans.length === 0) {
        offerSelect.disabled = true;
        offerCount.textContent = "";
        offerDetails.textContent = "";
        const option = document.createElement("option");
        option.value = "";
        option.textContent = "Нема соодветна понуда";
        offerSelect.append(option);
        apiStatus.textContent =
            "Нема понуда во МКД што го покрива избраниот износ и период.";
        calculate();
        return;
    }

    eligibleLoans.forEach((loan) => {
        const option = document.createElement("option");
        option.value = loan.id;
        option.textContent =
            `${loan.bankDescription} — ${loan.loanTypeDescription} — ` +
            `${formatPercent(loan.nominalInterestRate)}`;
        offerSelect.append(option);
    });

    const selectedLoan =
        eligibleLoans.find((loan) => loan.id === previousSelection) || eligibleLoans[0];
    offerSelect.value = selectedLoan.id;
    offerSelect.disabled = false;
    offerCount.textContent = `${eligibleLoans.length} достапни понуди`;
    apiStatus.textContent = "Понудите се од Народната банка и може да се променат.";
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
        bankDescription: String(loan.bankDescription || "Банка"),
        loanTypeDescription: String(loan.loanTypeDescription || "Кредит"),
        maxAmount,
        deadlineMonths,
        nominalInterestRate,
        totalCostRate: toNumber(loan.totalCostRate),
        urlLoan: loan.urlLoan,
    };
}

async function loadLoans() {
    loansLoaded = false;
    loans = [];
    eligibleLoans = [];
    retryButton.hidden = true;
    offerSelect.disabled = true;
    offerCount.textContent = "";
    offerDetails.textContent = "";
    apiStatus.textContent = "Се вчитуваат понуди од банките...";
    clearResults();

    try {
        const response = await getLoans();
        if (response?.isSuccess !== true || !Array.isArray(response.data)) {
            throw new Error("The loan API returned an invalid response.");
        }

        loans = response.data.map(normalizeLoan).filter(Boolean);
        if (loans.length === 0) {
            throw new Error("The loan API returned no usable MKD loan offers.");
        }

        loansLoaded = true;
        updateOffers();
    } catch (loadError) {
        console.error("Could not load loan offers:", loadError);
        offerSelect.replaceChildren();
        const option = document.createElement("option");
        option.value = "";
        option.textContent = "Понудите не се достапни";
        offerSelect.append(option);
        offerSelect.disabled = true;
        apiStatus.textContent =
            "Понудите не можеа да се вчитаат. Проверете ја интернет-врската и обидете се повторно.";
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

loadLoans();