import { getBankById, getLoans, getDeposits } from "../api.js";
import { onLanguageChange, t } from "../core/i18n.js";
import { formatCount, formatNumber } from "../core/formatting.js";
import { getSafeURL } from "../core/helpers.js";
import { showBankLogo } from "../core/bankLogo.js";
import { bindCompareButtons } from "../core/compare.js";
import { filterFields, productCard, showProduct } from "./products.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const bankId = Number(params.get("id") ?? params.get("bankId"));
const tabs = [...document.querySelectorAll(".product-tabs button")];
const list = $("product-list");
const dialog = $("product-details");
const products = {
    loans: {
        load: getLoans,
        filters: {},
        rows: null,
        syncCompare: bindCompareButtons(list, "loan"),
    },
    deposits: {
        load: getDeposits,
        filters: {},
        rows: null,
        syncCompare: bindCompareButtons(list, "deposit"),
    },
};
let bank;
let view = "loans";
let visible = [];
let opened;

function unwrap(result) {
    if (result?.isSuccess === false) throw new Error("Bank data unavailable");
    return result?.data ?? result;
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

function setLink(link, url, label) {
    const href = getSafeURL(url);
    link.hidden = !href;
    if (!href) {
        link.removeAttribute("href");
        return;
    }
    link.href = href;
    link.querySelector("span").textContent = label || new URL(href).hostname.replace(/^www\./, "");
}

function bankInformation() {
    const facts = [
        [t("bank.shortName"), bank.shortName],
        ["BIC", /^[A-Z0-9]{8,11}$/.test(bank.bic) ? bank.bic : null],
        [t("bank.status"), t(bank.isActive ? "bank.active" : "bank.inactive")],
    ];
    const emails = Array.isArray(bank.notifyOnEmailList)
        ? bank.notifyOnEmailList.map((email) => String(email).trim()).filter(Boolean)
        : [];
    if (emails.length) facts.push([t("bank.notifications"), emails]);

    const dl = $("bank-details").querySelector("dl");
    dl.replaceChildren();
    for (const [label, value] of facts) {
        if (value == null || value === "") continue;
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");
        dt.textContent = label;
        if (Array.isArray(value)) {
            dd.className = "email-pills";
            for (const email of value) {
                const pill = document.createElement("span");
                pill.className = "email-pill";
                pill.textContent = email;
                dd.append(pill);
            }
        } else {
            dd.textContent = value;
        }
        dl.append(dt, dd);
    }
    document.title = `${$("bank-name").textContent} | Sporedi+`;
}

function renderBank() {
    const name = bank.description || bank.shortName;
    $("bank-name").textContent = name;
    const hero = $("bank-hero");
    hero.querySelector(".bank-card__badge").textContent = (bank.shortName || name)
        .slice(0, 2)
        .toUpperCase();
    showBankLogo(hero, bank);
    setLink($("bank-website"), bank.baseUrl);
    bankInformation();
    $("bank-status").hidden = true;
    hero.hidden = false;
    $("products").hidden = false;
}

function message(element, key, retry) {
    element.hidden = !key;
    element.replaceChildren();
    if (!key) return;
    const text = document.createElement("span");
    text.textContent = t(key, { id: bankId });
    element.append(text);
    if (!retry) return;
    const action = document.createElement("button");
    action.type = "button";
    action.textContent = t("common.retry");
    action.addEventListener("click", retry);
    element.append(action);
}

function updateCounts() {
    for (const [key, { rows }] of Object.entries(products)) {
        $("count-" + key).textContent = rows ? formatNumber(rows.length) : "";
    }
}

function renderFilters() {
    const { rows, filters } = products[view];
    const fields = $("filter-fields");
    fields.replaceChildren();
    if (rows?.length) {
        for (const field of filterFields(view === "loans")) {
            const options = [
                ...new Set(rows.map(field.value).filter((v) => v != null && v !== "")),
            ];
            if (options.length < 2) continue;
            if (field.label === "common.term") {
                options.sort((a, b) => (Number(a) || 0) - (Number(b) || 0));
            }
            const label = document.createElement("label");
            label.textContent = t(field.label);
            const select = document.createElement("select");
            select.name = field.label;
            select.add(new Option(t("finder.any"), ""));
            for (const value of options) select.add(new Option(field.format(value), value));
            select.value = filters[field.label] ?? "";
            label.append(select);
            fields.append(label);
        }
    }
    $("filter-toggle").hidden = !fields.childElementCount;
    $("product-filters").hidden = !fields.childElementCount || !products[view].expanded;
    $("filter-toggle").setAttribute("aria-expanded", String(!$("product-filters").hidden));
}

function renderOffers() {
    const loans = view === "loans";
    const { rows, filters, error } = products[view];
    const active = filterFields(loans).filter((field) => filters[field.label]);
    $("filter-count").textContent = active.length ? `(${active.length})` : "";
    $("match-count").hidden = !active.length;
    list.replaceChildren();
    const status = $("product-status");
    if (error) {
        message(status, loans ? "loan.loadError" : "bank.depositError", () => loadProducts(view));
        return;
    }
    if (!rows) {
        message(status, loans ? "loan.loading" : "bank.loadingDeposits");
        return;
    }
    if (!rows.length) {
        message(status, loans ? "bank.noLoans" : "bank.noDeposits");
        return;
    }
    visible = rows.filter((row) =>
        active.every((field) => String(field.value(row)) === filters[field.label])
    );
    $("match-count").textContent = formatCount("finder.count", visible.length);
    message(status, visible.length ? null : "bank.noOffers");
    list.innerHTML = visible.map((row, index) => productCard(row, loans, index)).join("");
    products[view].syncCompare();
}

function setView(next) {
    view = next;
    for (const tab of tabs) {
        const active = tab.dataset.view === view;
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
    }
    $("offers").setAttribute("aria-labelledby", "tab-" + view);
    const loans = view === "loans";
    setLink(
        $("bank-rates"),
        loans ? bank.loanUrl : bank.depositUrl,
        t(loans ? "bank.loanRates" : "bank.depositRates")
    );
    renderFilters();
    renderOffers();
}

function revealProducts() {
    const section = $("products");
    if (
        section.getBoundingClientRect().top <
        section.querySelector(".product-bar").getBoundingClientRect().top
    ) {
        section.scrollIntoView({ block: "start" });
    }
}

for (const tab of tabs) {
    tab.addEventListener("click", () => {
        setView(tab.dataset.view);
        revealProducts();
    });
    tab.addEventListener("keydown", (event) => {
        const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const next =
            event.key === "Home"
                ? tabs[0]
                : event.key === "End"
                  ? tabs[1]
                  : tabs.find((t) => t !== tab);
        next.focus();
        next.click();
    });
}

$("filter-toggle").addEventListener("click", () => {
    const current = products[view];
    current.expanded = !current.expanded;
    $("product-filters").hidden = !current.expanded;
    $("filter-toggle").setAttribute("aria-expanded", String(current.expanded));
    revealProducts();
});
$("filter-fields").addEventListener("change", ({ target }) => {
    products[view].filters[target.name] = target.value;
    renderOffers();
});
$("clear-filters").addEventListener("click", () => {
    products[view].filters = {};
    renderFilters();
    renderOffers();
});

list.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-product")) {
        opened = visible[Number(button.dataset.product)];
        showProduct(opened, view === "loans");
        dialog.showModal();
        dialog.scrollTop = 0;
    }
});
$("close-details").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
    )
        dialog.close();
});

async function loadProducts(key) {
    const current = products[key];
    current.error = false;
    if (key === view) renderOffers();
    try {
        const data = unwrap(await current.load());
        const rows = Array.isArray(data) ? data : data?.items;
        if (!Array.isArray(rows)) throw new Error("Missing product list");
        current.rows = rows.filter((row) => belongsToBank(row, bank));
    } catch (error) {
        console.error(error);
        current.error = true;
    }
    updateCounts();
    if (key === view) {
        renderFilters();
        renderOffers();
    }
}

async function init() {
    if (!Number.isSafeInteger(bankId) || bankId <= 0) {
        message($("bank-status"), "bank.noSelection");
        return;
    }
    message($("bank-status"), "bank.loadingBank");
    try {
        const data = unwrap(await getBankById(bankId));
        if (!data?.description && !data?.shortName) throw new Error("Bank not found");
        bank = data;
    } catch (error) {
        console.error(error);
        message($("bank-status"), "bank.loadError", init);
        return;
    }
    renderBank();
    setView(view);
    await Promise.all([loadProducts("loans"), loadProducts("deposits")]);
}

onLanguageChange(() => {
    if (!bank) {
        if ($("bank-status").querySelector("button"))
            message($("bank-status"), "bank.loadError", init);
        else message($("bank-status"), bankId > 0 ? "bank.loadingBank" : "bank.noSelection");
        return;
    }
    bankInformation();
    updateCounts();
    setView(view);
    if (dialog.open) showProduct(opened, view === "loans");
});

init();
