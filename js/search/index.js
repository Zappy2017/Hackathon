import { getLoans } from "../api.js";

const PAGE_SIZE = 12;

const container = document.getElementById("destinations-container");
const countEl = document.getElementById("loans-count");
const searchEl = document.getElementById("loan-search");
const typeEl = document.getElementById("loan-type");
const currencyEl = document.getElementById("loan-currency");
const sortEl = document.getElementById("loan-sort");
const moreBtn = document.getElementById("load-more");

let allLoans = [];
let visibleLoans = [];
let shown = PAGE_SIZE;

const CURRENCY_CODES = { МКД: "MKD", ЕУР: "EUR", УСД: "USD" };

const normalize = (l) => ({
    id: l.loanId,
    bank: l.bankDescription,
    type: l.loanTypeDescription,
    rateType: l.interesetRateTypeDescription, // (sic) typo is in the API
    currency: CURRENCY_CODES[l.currencyDescription] ?? l.currencyDescription,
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
            })[c],
    );

const numberFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const formatTerm = (m) => (m >= 12 ? `${+(m / 12).toFixed(1)} yrs` : `${m} mo`);

const cardTemplate = (l) => `
    <article class="loan-card">
        <div class="loan-card__top">
            <div>
                <h3 class="loan-card__bank">${escapeHtml(l.bank)}</h3>
                <p class="loan-card__type">${escapeHtml(l.type)}</p>
            </div>
            <span class="badge badge--info">${escapeHtml(l.rateType)}</span>
        </div>

        <div class="loan-card__amount">
            ${numberFmt.format(l.maxAmount)} <small>${escapeHtml(l.currency)}</small>
        </div>

        <div class="loan-card__tags">
            <span class="badge ${l.secured ? "badge--success" : ""}">${l.secured ? "Secured" : "Unsecured"}</span>
            ${l.fxClause ? `<span class="badge badge--warning">FX clause</span>` : ""}
        </div>

        <div class="loan-card__meta">
            <div><span>Nominal rate</span><strong>${l.rate}%</strong></div>
            <div><span>Total cost</span><strong>${l.totalCost}%</strong></div>
            <div><span>Max term</span><strong>${formatTerm(l.months)}</strong></div>
        </div>

        ${l.note ? `<p class="loan-card__note" title="${escapeHtml(l.note)}">${escapeHtml(l.note)}</p>` : ""}

        <a class="loan-card__link" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">
            View offer <i class="fa-solid fa-arrow-up-right-from-square"></i>
        </a>
    </article>`;

function render() {
    countEl.textContent = `${visibleLoans.length} loan${visibleLoans.length === 1 ? "" : "s"} found`;

    if (!visibleLoans.length) {
        container.innerHTML = `<div class="loans-grid"><p class="empty-state">No loans match your filters.</p></div>`;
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

function applyFilters() {
    const q = searchEl.value.trim().toLowerCase();

    visibleLoans = allLoans
        .filter((l) => !typeEl.value || l.type === typeEl.value)
        .filter((l) => !currencyEl.value || l.currency === currencyEl.value)
        .filter(
            (l) =>
                !q ||
                [l.bank, l.type, l.note].some((v) =>
                    v.toLowerCase().includes(q),
                ),
        )
        .sort(sorters[sortEl.value]);

    shown = PAGE_SIZE;
    render();
}

function fillSelect(select, values) {
    [...new Set(values)].sort().forEach((v) => {
        select.insertAdjacentHTML(
            "beforeend",
            `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`,
        );
    });
}

async function init() {
    try {
        const res = await getLoans();
        if (!res?.isSuccess) throw new Error("Request failed");

        allLoans = res.data.map(normalize);
        fillSelect(
            typeEl,
            allLoans.map((l) => l.type),
        );
        fillSelect(
            currencyEl,
            allLoans.map((l) => l.currency),
        );
        applyFilters();
    } catch (err) {
        console.error(err);
        countEl.textContent = "Could not load loans.";
    }
}

[searchEl].forEach((el) => el.addEventListener("input", applyFilters));
[typeEl, currencyEl, sortEl].forEach((el) =>
    el.addEventListener("change", applyFilters),
);
moreBtn.addEventListener("click", () => {
    shown += PAGE_SIZE;
    render();
});

init();
