import { getBankById, getLoans, getDeposits } from "../api.js";
import { categoryLabel, onLanguageChange, t } from "../core/i18n.js";
import {
    formatBoolean,
    formatCurrency,
    formatDate,
    formatMonths,
    formatNumber,
    formatPercentage,
} from "../core/formatting.js";

/* ------------------------------------------------------------
   CONFIG
   The banks page links here as inspect.html?id=26
   (?bankId=26 is accepted too)
   ------------------------------------------------------------ */
const params = new URLSearchParams(location.search);
const BANK_ID = Number(params.get("id") ?? params.get("bankId")) || null;

/* ------------------------------------------------------------
   HELPERS
   ------------------------------------------------------------ */
const $ = (id) => document.getElementById(id);

const escapeHtml = (value = "") =>
    String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");

// Only allow http(s) links
const safeUrl = (url) => {
    try {
        const parsed = new URL(url);
        return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
    } catch {
        return "";
    }
};

/* Accepts the { isSuccess, data } envelope or the bare payload */
function unwrap(json) {
    if (json && json.isSuccess === false) {
        throw new Error("The request was not successful");
    }
    return json && json.data !== undefined ? json.data : json;
}

/* Accepts [..] or { items: [..] } after unwrapping */
function toArray(json) {
    const d = unwrap(json);
    if (Array.isArray(d)) return d;
    if (d && Array.isArray(d.items)) return d.items;
    return [];
}

function normalize(text) {
    return String(text ?? "")
        .normalize("NFKC")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}

/* Loans and deposits carry no bankId, only bankDescription,
   which matches the bank's own "description" field. */
function belongsToBank(row, bank) {
    const rowBank = normalize(row.bankDescription);
    if (!rowBank) return false;
    return rowBank === normalize(bank.description) || rowBank === normalize(bank.shortName);
}

/* ------------------------------------------------------------
   LOGO
   Logo fields are bare base64 strings (no data: prefix)
   ------------------------------------------------------------ */
function mimeFromBase64(b64) {
    if (b64.startsWith("iVBOR")) return "image/png";
    if (b64.startsWith("/9j/")) return "image/jpeg";
    if (b64.startsWith("R0lGOD")) return "image/gif";
    if (b64.startsWith("UklGR")) return "image/webp";
    if (b64.startsWith("PHN2Zy") || b64.startsWith("PD94bW")) return "image/svg+xml";
    return "image/png";
}

function pickLogoSrc(bank) {
    const raw = bank?.logoBase64 || bank?.logo;
    if (typeof raw !== "string" || !raw) return "";

    if (/^data:image\//.test(raw)) return raw;
    if (/^https?:\/\//.test(raw)) return raw;

    const b64 = raw.replace(/\s/g, "");
    return `data:${mimeFromBase64(b64)};base64,${b64}`;
}

/* ------------------------------------------------------------
   RENDER: BANK
   ------------------------------------------------------------ */
function renderBank(bank) {
    const logo = pickLogoSrc(bank);
    const logoHtml = logo
        ? `<img class="hero-logo" src="${escapeHtml(logo)}" alt="${escapeHtml(t("bank.logo", { bank: bank.shortName }))}" />`
        : "";

    $("bank-hero").innerHTML = `
        ${logoHtml}
        <div>
            <span class="pill ${bank.isActive ? "pill-green" : "pill-pink"}">
                ${bank.isActive ? t("bank.active") : t("bank.inactive")}
            </span>
            <h1>${escapeHtml(bank.shortName)}</h1>
            <p>${escapeHtml(bank.description)}</p>
        </div>`;

    const emails = (bank.notifyOnEmailList || [])
        .map((e) => `<span class="pill pill-neutral">${escapeHtml(e)}</span>`)
        .join("");

    const link = (url) => {
        const href = safeUrl(url);
        return href
            ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(href)}</a>`
            : "–";
    };

    $("bank-details").innerHTML = `
        <div class="info-grid">
            <div><div class="info-label">${t("bank.id")}</div><div class="info-value">${escapeHtml(bank.bankId)}</div></div>
            <div><div class="info-label">BIC</div><div class="info-value">${escapeHtml(bank.bic) || "–"}</div></div>
            <div><div class="info-label">${t("bank.website")}</div><div class="info-value">${link(bank.baseUrl)}</div></div>
            <div><div class="info-label">${t("bank.loanData")}</div><div class="info-value">${link(bank.loanUrl)}</div></div>
            <div><div class="info-label">${t("bank.depositData")}</div><div class="info-value">${link(bank.depositUrl)}</div></div>
            <div>
                <div class="info-label">${t("bank.notifications")}</div>
                <div class="email-list">${emails || "–"}</div>
            </div>
        </div>`;
}

/* ------------------------------------------------------------
   CELL FORMATTERS
   ------------------------------------------------------------ */
const EMPTY = "–";
const isEmpty = (v) => v === null || v === undefined || v === "";

const fmt = {
    text: (v) => (isEmpty(v) ? EMPTY : escapeHtml(v)),

    category: (v) => fmt.text(categoryLabel(v)),
    currency: (v) => fmt.text(formatCurrency(v)),
    money: (v) => (isEmpty(v) ? EMPTY : formatNumber(v, 2)),
    percent: (v) => (isEmpty(v) ? EMPTY : formatPercentage(v, 2)),
    months: (v) => (isEmpty(v) ? EMPTY : formatMonths(v)),

    bool: (v) =>
        isEmpty(v)
            ? EMPTY
            : `<span class="pill ${v ? "pill-green" : "pill-neutral"}">${formatBoolean(v)}</span>`,

    link: (v) => {
        const href = safeUrl(v);
        return href
            ? `<a class="cell-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${t("common.open")}</a>`
            : EMPTY;
    },

    date: (v) => isEmpty(v) ? EMPTY : formatDate(v, {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    }),
};

/* ------------------------------------------------------------
   COLUMN DEFINITIONS
   label: translation key, key: field in the API row,
   format: formatter above, wrap: allow long text to wrap
   ------------------------------------------------------------ */
const COLUMNS = {
    loans: [
        { label: "common.id", key: "loanId", format: fmt.text },
        { label: "common.type", key: "loanTypeDescription", format: fmt.category },
        { label: "common.currency", key: "currencyDescription", format: fmt.currency },
        { label: "loan.maxAmount", key: "maxAmount", format: fmt.money },
        { label: "common.term", key: "deadlineMonths", format: fmt.months },
        {
            label: "loan.nominalRate",
            key: "nominalInterestRate",
            format: fmt.percent,
        },
        { label: "loan.totalCost", key: "totalCostRate", format: fmt.percent },
        {
            label: "loan.rateType",
            key: "interesetRateTypeDescription",
            format: fmt.category,
        },
        { label: "loan.incomeType", key: "incomeTypeDescription", format: fmt.category },
        { label: "loan.fxClause", key: "foreignExchangeClause", format: fmt.bool },
        { label: "loan.isSecured", key: "isLoanSecured", format: fmt.bool },
        { label: "common.notes", key: "additionalData", format: fmt.text, wrap: true },
        { label: "common.source", key: "urlLoan", format: fmt.link },
        { label: "common.updated", key: "timestamp", format: fmt.date },
    ],
    deposits: [
        { label: "common.id", key: "depozitId", format: fmt.text },
        { label: "common.currency", key: "currencyDescription", format: fmt.currency },
        { label: "common.term", key: "deadlineMonths", format: fmt.months },
        {
            label: "loan.nominalRate",
            key: "nominalInterestRate",
            format: fmt.percent,
        },
        {
            label: "loan.rateType",
            key: "interesetRateTypeDescription",
            format: fmt.category,
        },
        { label: "deposit.minimum", key: "maxAmount", format: fmt.money },
        { label: "bank.sightDeposit", key: "isSightDeposit", format: fmt.bool },
        { label: "common.notes", key: "additionalData", format: fmt.text, wrap: true },
        { label: "common.source", key: "urlDeposit", format: fmt.link },
        { label: "common.updated", key: "timestamp", format: fmt.date },
    ],
};

/* ------------------------------------------------------------
   RENDER: TABLE
   ------------------------------------------------------------ */
const state = {
    view: "loans",
    loans: null,
    deposits: null,
    error: {},
};

function readSelectedIds() {
    try {
        const ids = JSON.parse(localStorage.getItem("compareLoanIds"));
        return Array.isArray(ids) ? ids.slice(0, 2).map(String) : [];
    } catch {
        return [];
    }
}

function updateSelection() {
    const selected = readSelectedIds();

    document.querySelectorAll("tr[data-loan-id]").forEach((row) => {
        const isSelected = selected.includes(row.dataset.loanId);
        row.classList.toggle("is-selected", isSelected);
        row.setAttribute("aria-selected", isSelected);
        row.setAttribute("aria-disabled", !isSelected && selected.length >= 2);
    });

    if (state.view === "loans" && state.loans?.length) {
        $("table-title").textContent = t("bank.selection", { count: selected.length });
    }
}

function toggleLoan(id) {
    if (readSelectedIds().includes(id)) window.removeFromCompare(id);
    else window.addToCompare(id); // saves to localStorage, max two

    updateSelection();
}

function makeRowsSelectable(wrapper, rows) {
    wrapper.querySelectorAll("tbody tr").forEach((tr, i) => {
        const id = String(rows[i].loanId);
        tr.dataset.loanId = id;
        tr.tabIndex = 0;

        tr.addEventListener("click", (e) => {
            if (!e.target.closest("a")) toggleLoan(id);
        });
        tr.addEventListener("keydown", (e) => {
            if (e.target !== tr || (e.key !== "Enter" && e.key !== " ")) return;
            e.preventDefault();
            toggleLoan(id);
        });
    });

    updateSelection();
}

window.addEventListener("compare:change", updateSelection);
window.addEventListener("storage", updateSelection);

function renderTable() {
    const view = state.view;
    const rows = state[view];
    const wrapper = $("table-wrapper");
    const loans = view === "loans";
    $("table-title").textContent = loans ? t("common.loans") : t("common.deposits");

    if (state.error[view]) {
        const message = loans ? t("loan.loadError") : t("bank.depositError");
        wrapper.innerHTML = `<div class="state"><strong>${message}</strong>${t("bank.retry")}</div>`;
        return;
    }

    if (rows === null) {
        const loading = loans ? t("loan.loading") : t("bank.loadingDeposits");
        wrapper.innerHTML = `<div class="state"><div class="spinner"></div>${loading}</div>`;
        return;
    }

    if (!rows.length) {
        const message = loans ? t("bank.noLoans") : t("bank.noDeposits");
        wrapper.innerHTML = `<div class="state">${message}</div>`;
        return;
    }

    const columns = COLUMNS[view];

    wrapper.innerHTML = `
        <table>
            <thead>
                <tr>${columns.map((c) => `<th>${escapeHtml(t(c.label))}</th>`).join("")}</tr>
            </thead>
            <tbody>
                ${rows
                    .map(
                        (r) =>
                            `<tr>${columns
                                .map(
                                    (c) =>
                                        `<td${c.wrap ? ' class="cell-wrap"' : ""}>${c.format(r[c.key])}</td>`
                                )
                                .join("")}</tr>`
                    )
                    .join("")}
            </tbody>
        </table>`;

    if (view === "loans") makeRowsSelectable(wrapper, rows);
}

function updateCounts() {
    $("count-loans").textContent = state.loans ? `(${formatNumber(state.loans.length)})` : "";
    $("count-deposits").textContent = state.deposits ? `(${formatNumber(state.deposits.length)})` : "";
}

function setView(view) {
    state.view = view;
    document.querySelectorAll(".toggle button").forEach((b) => {
        const active = b.dataset.view === view;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active);
    });
    renderTable();
}

document
    .querySelectorAll(".toggle button")
    .forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));

/* ------------------------------------------------------------
   INIT
   ------------------------------------------------------------ */
function showBankError() {
    const title = BANK_ID ? t("bank.loadError", { id: BANK_ID }) : t("bank.noSelection");
    const message = BANK_ID ? t("bank.retry") : t("bank.selectBank");
    $("bank-hero").innerHTML =
        `<div class="state" style="width:100%;color:inherit"><strong>${title}</strong>${message}</div>`;
    $("bank-details").innerHTML = "";
    $("table-wrapper").innerHTML = `<div class="state">${t("bank.noProducts")}</div>`;
}

async function init() {
    if (!BANK_ID) {
        showBankError();
        onLanguageChange(showBankError);
        return;
    }

    let bank;
    try {
        bank = unwrap(await getBankById(BANK_ID));
        if (!bank) throw new Error("Bank not found");
        renderBank(bank);
    } catch (err) {
        console.error(err);
        showBankError();
        onLanguageChange(showBankError);
        return;
    }

    const load = async (key, fn) => {
        try {
            const all = toArray(await fn());
            state[key] = all.filter((row) => belongsToBank(row, bank));
        } catch (err) {
            console.error(err);
            state.error[key] = true;
            state[key] = [];
        }
        updateCounts();
        if (state.view === key) renderTable();
    };

    onLanguageChange(() => {
        renderBank(bank);
        updateCounts();
        renderTable();
    });
    renderTable();
    await Promise.all([load("loans", getLoans), load("deposits", getDeposits)]);
}

init();
