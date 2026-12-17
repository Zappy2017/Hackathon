import { categoryLabel, onLanguageChange, t } from "../../core/i18n.js";
import { formatAmount, formatNumber, formatPercentage } from "../../core/formatting.js";
import {
    getLoans,
    getDeposits,
    getBanks,
    getBankById,
    getLoanTypes,
    getCurrencies,
    getInterestRateTypes,
    getLoanDeadlineMonths,
    getDepositDeadlineMonths,
    getIncomeTypes,
} from "../../api.js";

async function getBanksFull() {
    const list = await getBanks();
    if (!list?.isSuccess) throw new Error("getBanks() failed");

    return Promise.all(
        list.data.map(async (bank) => {
            try {
                const res = await getBankById(bank.bankId);
                if (!res?.isSuccess) throw new Error("isSuccess is false");

                const merged = { ...bank, ...res.data }; // detail values win on overlap
                return { ...merged, logo: merged.logo ?? merged.logoBase64 ?? null };
            } catch (error) {
                console.warn(`No details for bank ${bank.bankId}:`, error.message);
                return { ...bank, logo: null }; // keep the bank even if its details fail
            }
        })
    );
}

export function renderEmptyState(containers, title, message, icon) {
    containers.products.innerHTML = `
        <div class="comparison-empty">
            <i class="${icon}"></i>
            <h2 data-i18n="${title}">${t(title)}</h2>
            <p data-i18n="${message}">${t(message)}</p>

            <div class="loan-picker" aria-live="polite">
                <p data-i18n="loan.loading">${t("loan.loading")}</p>
            </div>

            <a href="index.html" class="back-link">
                <i class="fa-solid fa-arrow-left"></i>
                <span data-i18n="common.back">${t("common.back")}</span>
            </a>
        </div>
    `;

    containers.summary.innerHTML = "";
    containers.sections.innerHTML = "";
    containers.additional.innerHTML = "";
    containers.disclaimer.innerHTML = "";
    containers.footer.innerHTML = "";

    renderLoanTable(containers.products.querySelector(".loan-picker"));
}

// Same keys as compare.js
const STORAGE_KEYS = { loan: "compareLoanIds", deposit: "compareDepositIds" };

function readSelectedIds(type = "loan") {
    try {
        const ids = JSON.parse(localStorage.getItem(STORAGE_KEYS[type]));
        return Array.isArray(ids) ? ids.slice(0, 2).map(String) : [];
    } catch {
        return [];
    }
}

// function redirectIfComplete() {
//     const [loan1, loan2] = readSelectedIds();
//     if (!loan1 || !loan2) return;

//     // Don't reload forever if we're already on this comparison
//     const params = new URLSearchParams(location.search);
//     if (params.get("loan1") === loan1 && params.get("loan2") === loan2) return;

//     location.replace("comparison.html?" + new URLSearchParams({ loan1, loan2 }));
// }

const percent = (value) => formatPercentage(value, 2);
const months = (value) =>
    value == null ? "—" : t("common.monthsShort", { count: formatNumber(value) });

// Global filter state, keyed by request parameter name. "" or missing means "all"
const filterState = { loans: {}, deposits: {} };

// "param" names match the getLoans/getDeposits arguments in api.js
const FILTERS = {
    loans: [
        {
            param: "loanTypeId",
            label: "filter.loanType",
            load: () => getLoanTypes(),
            format: (text) => categoryLabel(text),
        },
        {
            param: "interesetRateTypeId",
            label: "filter.rateType",
            load: () => getInterestRateTypes(),
        },
        { param: "currencyId", label: "filter.currency", load: () => getCurrencies() },
        {
            param: "deadlineMonths",
            label: "filter.term",
            load: () => getLoanDeadlineMonths(),
            format: (text) => months(text),
        },
        { param: "incomeTypeId", label: "filter.income", load: () => getIncomeTypes() },
        {
            param: "isLoanSecured",
            label: "filter.secured",
            // No API function for this one
            load: async () => [
                { id: true, name: "filter.yes" },
                { id: false, name: "filter.no" },
            ],
            format: (key) => t(key),
        },
    ],
    deposits: [
        {
            param: "interesetRateTypeId",
            label: "filter.rateType",
            load: () => getInterestRateTypes(),
        },
        { param: "currencyId", label: "filter.currency", load: () => getCurrencies() },
        {
            param: "deadlineMonths",
            label: "filter.term",
            load: () => getDepositDeadlineMonths(),
            format: (text) => months(text),
        },
    ],
};

// Only the filters that have a value
const getParams = (key) =>
    Object.fromEntries(Object.entries(filterState[key]).filter(([, value]) => value !== ""));

// Accepts plain values (12, "EUR") or objects with an id and a description
function toOption(item) {
    if (typeof item !== "object") return { value: item, text: item };

    const idKey = "id" in item ? "id" : Object.keys(item).find((k) => k.endsWith("Id"));
    const value = item[idKey] ?? item.value ?? item.deadlineMonths;
    return { value, text: item.description ?? item.name ?? value };
}

function renderFilters(form, key) {
    const state = filterState[key];

    form.innerHTML =
        FILTERS[key]
            .map(
                ({ param, label }) => `
                <label class="filter">
                    <span>${t(label)}</span>
                    <select name="${param}">
                        <option value="">${t("filter.all")}</option>
                    </select>
                </label>`
            )
            .join("") +
        `<button type="submit" class="filter-search">
            <i class="fa-solid fa-filter" aria-hidden="true"></i>
            <span>${t("filter.search")}</span>
        </button>`;

    FILTERS[key].forEach(async ({ param, load, format }) => {
        const select = form.querySelector(`[name="${param}"]`);
        select.addEventListener("change", () => (state[param] = select.value));

        try {
            const response = await load();
            // Some endpoints nest the list: { data: { data: [...] } }
            let items = response;
            while (items && !Array.isArray(items)) items = items.data;
            if (!items) throw new Error("No list in response");

            items.map(toOption).forEach(({ value, text }) => {
                select.add(new Option(format ? format(text) : text, value));
            });
            select.value = state[param] ?? "";
        } catch (error) {
            console.warn(`Failed to load options for ${param}:`, error);
        }
    });
}

const TABLES = {
    loans: {
        type: "loan",
        idField: "loanId",
        selectable: true,
        loadingKey: "loan.loading",
        label: "compare.loans",
        emptyKey: "compare.noLoans",
        fetch: (params) => getLoans(params),
        selectable: true,
        columns: [
            ["common.bank", (l) => l.bankDescription],
            ["common.loan", (l) => categoryLabel(l.loanTypeDescription)],
            ["loan.maxAmount", (l) => formatAmount(l.maxAmount, l.currencyDescription)],
            ["common.term", (l) => months(l.deadlineMonths)],
            ["loan.nominalRate", (l) => percent(l.nominalInterestRate)],
            ["loan.totalCostShort", (l) => percent(l.totalCostRate)],
        ],
    },
    deposits: {
        type: "deposit",
        idField: "depozitId",
        selectable: true,
        loadingKey: "loan.loading",
        label: "compare.deposits",
        emptyKey: "compare.noDeposits",
        fetch: (params) => getDeposits(params),
        columns: [
            ["common.bank", (d) => d.bankDescription],
            // "intereset" is spelled this way in the API response
            ["deposit.rateType", (d) => d.interesetRateTypeDescription],
            ["deposit.maxAmount", (d) => formatAmount(d.maxAmount, d.currencyDescription)],
            [
                "common.term",
                (d) => (d.isSightDeposit ? t("deposit.sight") : months(d.deadlineMonths)),
            ],
            ["loan.nominalRate", (d) => percent(d.nominalInterestRate)],
        ],
    },
};

// Same name as before, so existing callers keep working
function renderLoanTable(target) {
    let active = "loans";

    target.innerHTML = `
        <div class="table-toggle" role="group">
            ${Object.keys(TABLES)
                .map((key) => `<button type="button" data-table="${key}"></button>`)
                .join("")}
        </div>
        <form class="filters"></form>
        <div class="table-view"></div>
    `;

    const toggle = target.querySelector(".table-toggle");
    const buttons = toggle.querySelectorAll("button");
    const form = target.querySelector(".filters");

    const updateToggle = () => {
        buttons.forEach((button) => {
            const key = button.dataset.table;
            button.textContent = t(TABLES[key].label);
            button.setAttribute("aria-pressed", key === active);
        });
    };

    const showTable = () => {
        const config = TABLES[active];
        const params = getParams(active);

        // A fresh container each time: a slow earlier request sees that its
        // own container is disconnected and does nothing
        const view = document.createElement("div");
        view.className = "table-view";
        target.querySelector(".table-view").replaceWith(view);
        return renderTableView(view, config, params);
    };

    const show = () => {
        updateToggle();
        renderFilters(form, active);
        return showTable();
    };

    buttons.forEach((button) => {
        button.addEventListener("click", () => {
            if (button.dataset.table === active) return;
            active = button.dataset.table;
            show();
        });
    });

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        showTable();
    });

    onLanguageChange(() => {
        if (!toggle.isConnected) return;
        updateToggle();
        renderFilters(form, active);
    });

    return show();
}

let logosPromise;

// Loaded once and shared by both tables
function loadLogos() {
    logosPromise ??= getBanksFull()
        .then(
            (banks) =>
                new Map(
                    banks
                        .filter((b) => b.logo)
                        .flatMap((b) => [
                            [String(b.bankId), b.logo],
                            [b.description, b.logo],
                        ])
                )
        )
        .catch((error) => {
            console.warn("Failed to load bank logos:", error);
            logosPromise = undefined; // retry next time
            return new Map();
        });

    return logosPromise;
}

function addLogo(cell, item, logos) {
    const logo = logos.get(String(item.bankId)) ?? logos.get(item.bankDescription);
    if (!logo) return;

    const img = document.createElement("img");
    img.className = "bank-logo";
    img.src = `data:image/png;base64,${logo}`;
    img.alt = ""; // the bank name is right next to it
    cell.prepend(img);
}

async function renderTableView(target, config, params) {
    const { columns, selectable, emptyKey, type, idField, idFields = [idField] } = config;

    target.innerHTML = `
        <div class="table-loading" role="status">
            <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
            <span data-i18n="${config.loadingKey}">${t(config.loadingKey)}</span>
        </div>
    `;

    try {
        const { isSuccess, data: items } = await config.fetch(params);

        // The view may have been switched or re-rendered while we were waiting
        if (!target.isConnected) return;

        if (!isSuccess) throw new Error("Request was not successful");

        if (!items?.length) {
            target.innerHTML = `<p data-i18n="${emptyKey}">${t(emptyKey)}</p>`;
            return;
        }

        const itemIds = items.map((item) => {
            const id = idFields.map((field) => item[field]).find((value) => value != null);
            if (id == null) throw new Error(`Missing ${idFields.join(" or ")} for ${type}`);
            return String(id);
        });

        target.innerHTML = `
            <table class="loan-table">
                <thead><tr>${columns.map(() => '<th scope="col"></th>').join("")}</tr></thead>
                <tbody>
                    ${items.map(() => `<tr ${selectable ? 'tabindex="0"' : ""}>${"<td></td>".repeat(columns.length)}</tr>`).join("")}
                </tbody>
            </table>
        `;

        const rows = target.querySelectorAll("tbody tr");

        const update = () => {
            // The pill or another tab may have changed the selection
            if (!target.isConnected) {
                window.removeEventListener("compare:change", update);
                window.removeEventListener("storage", update);
                return;
            }

            const selected = readSelectedIds(type);
            const otherSelected = readSelectedIds(type === "loan" ? "deposit" : "loan").length > 0;

            rows.forEach((row, index) => {
                const isSelected = selected.includes(itemIds[index]);

                row.classList.toggle("is-selected", isSelected);
                row.setAttribute("aria-selected", isSelected);
                row.setAttribute(
                    "aria-disabled",
                    !isSelected && (otherSelected || selected.length >= 2)
                );
            });
        };

        let logos = new Map();

        const fill = () => {
            if (!target.isConnected) return;

            const labels = columns.map(([key]) => t(key));
            target.querySelectorAll("th").forEach((header, i) => {
                header.textContent = labels[i];
            });

            rows.forEach((row, index) => {
                columns.forEach(([, getValue], i) => {
                    row.cells[i].textContent = getValue(items[index]) || "—";
                    if (i === 0) addLogo(row.cells[i], items[index], logos); // bank column
                    if (i >= 2) row.cells[i].dataset.label = labels[i];
                });
            });

            if (selectable) update();
        };

        fill();
        onLanguageChange(fill);

        loadLogos().then((map) => {
            logos = map;
            fill();
        });

        if (!selectable) return;

        rows.forEach((row, index) => {
            const select = () => {
                const id = itemIds[index];

                // Clicking a picked row again removes it
                if (readSelectedIds(type).includes(id)) {
                    window.removeFromCompare(id, type);
                } else {
                    window.addToCompare(id, type);
                }
                update();
            };

            row.addEventListener("click", select);
            row.addEventListener("keydown", (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;

                event.preventDefault();
                select();
            });
        });

        // Drop saved items that no longer exist. Only safe on the unfiltered list
        if (!Object.keys(params).length) {
            const available = new Set(itemIds);
            readSelectedIds(type)
                .filter((id) => !available.has(id))
                .forEach((id) => window.removeFromCompare(id, type));
        }

        window.addEventListener("compare:change", update);
        window.addEventListener("storage", update);
        update();
    } catch (error) {
        console.error("Failed to load table:", error);

        if (target.isConnected) {
            target.innerHTML = `<p data-i18n="compare.refresh">${t("compare.refresh")}</p>`;
        }
    }
}
