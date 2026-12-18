import { getLoans } from "../api.js";
import { availableLanguages, categoryLabel, onLanguageChange, t } from "../core/i18n.js";
import {
    formatCount,
    formatCurrency,
    formatMoneyNumber,
    formatNumber,
    formatPercentage,
} from "../core/formatting.js";

const PAGE_SIZE = 12;

const container = document.getElementById("destinations-container");
const countEl = document.getElementById("loans-count");
const searchEl = document.getElementById("loan-search");
searchEl.value = new URLSearchParams(location.search).get("q") ?? "";
const typeEl = document.getElementById("loan-type");
const currencyEl = document.getElementById("loan-currency");
const sortEl = document.getElementById("loan-sort");
const moreBtn = document.getElementById("load-more");

let allLoans = [];
let visibleLoans = [];
let shown = PAGE_SIZE;

// Match Albanian queries whether or not the user types ë and ç.
function searchText(value) {
    return String(value).toLowerCase().replaceAll("ë", "e").replaceAll("ç", "c");
}

const normalize = (l) => ({
    id: l.loanId,
    bank: l.bankDescription ?? "",
    type: l.loanTypeDescription ?? "",
    searchTerms: [
        l.bankDescription,
        l.loanTypeDescription,
        ...availableLanguages.map(({ code }) => categoryLabel(l.loanTypeDescription, code)),
        l.additionalData,
    ]
        .filter(Boolean)
        .map(searchText),
    rateType: l.interesetRateTypeDescription, // (sic) typo is in the API
    currency: l.currencyDescription,
    maxAmount: Number(l.maxAmount),
    months: Number(l.deadlineMonths),
    rate: Number(l.nominalInterestRate),
    totalCost: Number(l.totalCostRate),
    secured: l.isLoanSecured,
    fxClause: l.foreignExchangeClause,
    note: l.additionalData ?? "",
    url: l.urlLoan,
});

const escapeHtml = (s) =>
    String(s ?? "").replace(
        /[&<>"']/g,
        (c) =>
            ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
            })[c]
    );

const formatTerm = (months) =>
    months >= 12
        ? t("common.yearsShort", { count: formatNumber(months / 12, 0, 1) })
        : t("common.monthsShort", { count: formatNumber(months) });

const cardTemplate = (l) => `
    <article class="loan-card">
        <div class="loan-card__top">
            <div>
                <h3 class="loan-card__bank">${escapeHtml(l.bank)}</h3>
                <p class="loan-card__type">${escapeHtml(categoryLabel(l.type))}</p>
            </div>
            <span class="badge badge--info">${escapeHtml(categoryLabel(l.rateType))}</span>
        </div>

        <div class="loan-card__amount">
            ${formatMoneyNumber(l.maxAmount, 0, 0)} <small>${escapeHtml(formatCurrency(l.currency))}</small>
        </div>

        <div class="loan-card__tags">
            <span class="badge ${l.secured ? "badge--success" : ""}">${l.secured ? t("loan.secured") : t("loan.unsecured")}</span>
            ${l.fxClause ? `<span class="badge badge--warning">${t("loan.fxClause")}</span>` : ""}
        </div>

        <div class="loan-card__meta">
            <div><span>${t("loan.interestRate")}</span><strong>${formatPercentage(l.rate)}</strong></div>
            <div><span>${t("loan.totalCostShort")}</span><strong>${formatPercentage(l.totalCost)}</strong></div>
            <div><span>${t("loan.maxTerm")}</span><strong>${formatTerm(l.months)}</strong></div>
        </div>

        ${l.note ? `<p class="loan-card__note" title="${escapeHtml(l.note)}">${escapeHtml(l.note)}</p>` : ""}

        <a class="loan-card__link" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">
            ${t("loan.offer")} <i class="fa-solid fa-arrow-up-right-from-square"></i>
        </a>
    </article>`;

function render() {
    countEl.textContent = formatCount("search.count", visibleLoans.length);

    if (!visibleLoans.length) {
        container.innerHTML = `<div class="loans-grid"><p class="empty-state">${t("search.noMatches")}</p></div>`;
        moreBtn.hidden = true;
        return;
    }

    container.innerHTML = `<div class="loans-grid">${visibleLoans
        .slice(0, shown)
        .map(cardTemplate)
        .join("")}</div>`;

    moreBtn.hidden = shown >= visibleLoans.length;
}

const sorters = {
    "rate-asc": (a, b) => a.rate - b.rate,
    "cost-asc": (a, b) => a.totalCost - b.totalCost,
    "amount-desc": (a, b) => b.maxAmount - a.maxAmount,
    "term-desc": (a, b) => b.months - a.months,
};

function applyFilters(keepPage = false) {
    const q = searchText(searchEl.value.trim());

    visibleLoans = allLoans
        .filter((l) => !typeEl.value || l.type === typeEl.value)
        .filter((l) => !currencyEl.value || l.currency === currencyEl.value)
        .filter((l) => !q || l.searchTerms.some((term) => term.includes(q)))
        .sort(sorters[sortEl.value]);

    if (!keepPage) shown = PAGE_SIZE;
    render();
}

function fillSelect(select, values, label) {
    const previous = select.value;
    const options = [...new Set(values.filter(Boolean))]
        .sort()
        .map((value) => new Option(label(value), value));

    select.replaceChildren(select.options[0], ...options);
    select.value = previous;
}

function renderResults() {
    fillSelect(
        typeEl,
        allLoans.map((loan) => loan.type),
        categoryLabel
    );
    fillSelect(
        currencyEl,
        allLoans.map((loan) => loan.currency),
        formatCurrency
    );
    applyFilters(true);
}

async function init() {
    try {
        const res = await getLoans();
        if (!res?.isSuccess) throw new Error("Request failed");

        allLoans = res.data.map(normalize);
        delete countEl.dataset.i18n;
        renderResults();
        onLanguageChange(renderResults);
    } catch (err) {
        console.error(err);
        countEl.dataset.i18n = "loan.loadError";
        countEl.textContent = t("loan.loadError");
    }
}

searchEl.addEventListener("input", () => applyFilters());
[typeEl, currencyEl, sortEl].forEach((el) => el.addEventListener("change", () => applyFilters()));
moreBtn.addEventListener("click", () => {
    shown += PAGE_SIZE;
    render();
});

init();
