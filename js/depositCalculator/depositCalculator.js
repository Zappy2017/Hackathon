import { getDeposits } from "../api.js";
import { categoryLabel, onLanguageChange, t } from "../core/i18n.js";
import { formatAmount, formatCount, formatMonths } from "../core/formatting.js";
import { depositRows, depositTerms, prepareDeposits, rankDeposits } from "./depositEngine.js";
import { depositCard, renderDepositDetails } from "./depositResults.js";

const $ = (id) => document.getElementById(id);
const form = $("form");
const amount = $("amount");
const amountRange = $("amount-range");
const currency = $("currency");
const term = $("term-select");
const termRange = $("term");
const tax = $("tax");
const bank = $("bank");
const rateType = $("rate-type");
const sort = $("deposit-sort");
const list = $("ranked-offers");
const more = $("more-offers");
const dialog = $("deposit-details");
const selected = new Set();
const amounts = new Map();
let previousCurrency = "MKD";
let state = "loading";
let deposits = [];
let ranked = [];
let expanded = false;
let input;
let openIds = [];

function options(select, values, label, any = false) {
    const previous = select.value;
    const items = [...new Set(values.filter(Boolean))];
    select.replaceChildren(...items.map((value) => new Option(label(value), value)));
    if (any) select.prepend(new Option(t("finder.any"), ""));
    select.value = items.map(String).includes(previous) ? previous : select.options[0]?.value ?? "";
}

function updateFilters() {
    const available = deposits.filter((d) => d.currency === currency.value && d.months === Number(term.value));
    options(bank, available.map((d) => d.bank).sort((a, b) => a.localeCompare(b)), String, true);
    options(rateType, available.map((d) => d.rateType), categoryLabel, true);
}

function updateTerms() {
    const months = depositTerms(deposits, currency.value);
    const previous = Number(term.value) || 12;
    options(term, months, formatMonths);
    if (months.includes(previous)) term.value = String(previous);
    else if (months.includes(12)) term.value = "12";
    term.disabled = months.length === 0;
    termRange.max = Math.max(0, months.length - 1);
    termRange.value = term.selectedIndex;
    termRange.disabled = months.length < 2;
    updateFilters();
}

function updateCurrency() {
    const code = currency.value;
    if (previousCurrency !== code) {
        // Remember each amount separately. Changing units is not a conversion.
        amounts.set(previousCurrency, amount.value);
        amount.value = amounts.get(code) ?? (code === "MKD" ? "100000" : "5000");
        previousCurrency = code;
    }
    const denars = code === "MKD";
    amountRange.min = amountRange.step = denars ? 1000 : 50;
    amountRange.max = Math.max(denars ? 1000000 : 50000, Number(amount.value));
    amountRange.value = amount.value;
    updateTerms();
}

function syncSelection() {
    list.querySelectorAll("[data-compare-deposit]").forEach((button) => {
        const active = selected.has(button.dataset.compareDeposit);
        button.setAttribute("aria-pressed", String(active));
        button.disabled = !active && selected.size === 2;
        button.textContent = t(active ? "finder.remove" : "nav.compare");
    });
    $("deposit-selection").hidden = !selected.size;
    $("selection-count").textContent = t("deposit.selected", { count: selected.size });
    $("compare-deposits").disabled = selected.size !== 2;
}

function renderCards() {
    const visible = expanded ? ranked : ranked.slice(0, 3);
    list.innerHTML = visible.map((offer, i) => depositCard(offer, i + 1)).join("");
    more.hidden = ranked.length <= 3;
    more.textContent = expanded ? t("finder.less") : t("finder.all", { count: ranked.length });
    more.setAttribute("aria-expanded", String(expanded));
    syncSelection();
}

function render() {
    input = {
        currency: currency.value,
        amount: amount.valueAsNumber,
        months: Number(term.value),
        tax: tax.valueAsNumber,
        bank: bank.value,
        rateType: rateType.value,
        early: $("early").checked,
        topUp: $("top-up").checked,
    };
    const valid = form.checkValidity();
    const ready = state === "ready" && valid;
    $("error").textContent = valid ? "" : t("deposit.invalid");
    for (const field of [amount, tax]) field.setAttribute("aria-invalid", String(!field.validity.valid));
    if (amount.validity.valid) amountRange.setAttribute("aria-valuetext", formatAmount(input.amount, input.currency));
    if (input.months) termRange.setAttribute("aria-valuetext", formatMonths(input.months));
    const count = [input.bank, input.rateType, input.tax, input.early, input.topUp].filter(Boolean).length;
    $("filter-count").textContent = count ? `(${count})` : "";

    ranked = ready ? rankDeposits(deposits, input, sort.value) : [];
    for (const id of selected) {
        if (!ranked.some((offer) => offer.deposit.id === id)) selected.delete(id);
    }
    $("deposit-count").textContent = ready
        ? `${formatCount("finder.count", ranked.length)} (${input.currency})` : t("finder.results");
    sort.disabled = !ranked.length;
    const status = $("status");
    status.textContent = "";
    if (state === "loading") status.textContent = t("calculator.loadingStatus");
    else if (state === "error") status.textContent = t("calculator.error");
    else if (ready && !ranked.length) status.textContent = t("finder.noMatch");
    $("retry").hidden = state !== "error";
    $("deposit-source").hidden = !ranked.length;
    $("deposit-priority").hidden = sort.value !== "earnings" ||
        !ranked.some((o) => o.conditional) || !ranked.some((o) => !o.conditional);
    renderCards();
}

function openDetails(ids) {
    const offers = ids.map((id) => ranked.find((offer) => offer.deposit.id === id));
    if (!offers.length || offers.some((offer) => !offer)) return;
    openIds = ids;
    renderDepositDetails(offers, input, ranked.indexOf(offers[0]) + 1, sort.value);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
}

async function loadDeposits() {
    state = "loading";
    render();
    try {
        const rows = depositRows(await getDeposits());
        deposits = prepareDeposits(rows);
        const currencies = deposits.map((d) => d.currency);
        options(currency, currencies.length ? currencies : ["MKD"], String);
        currency.disabled = !deposits.length;
        updateCurrency();
        state = "ready";
    } catch (error) {
        console.error("Could not load deposits", error);
        state = "error";
    }
    render();
}

form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("input", ({ target }) => {
    if (target.tagName !== "INPUT") return;
    if (target === amountRange) amount.value = amountRange.value;
    if (target === amount && amount.value) {
        if (amount.valueAsNumber > Number(amountRange.max)) amountRange.max = amount.value;
        amountRange.value = amount.value;
    }
    if (target === termRange) {
        term.selectedIndex = Number(termRange.value);
        updateFilters();
    }
    expanded = false;
    render();
});
form.addEventListener("change", ({ target }) => {
    if (target.tagName !== "SELECT") return;
    if (target === currency) updateCurrency();
    if (target === term) {
        termRange.value = term.selectedIndex;
        updateFilters();
    }
    expanded = false;
    render();
});
$("reset-filters").addEventListener("click", () => {
    bank.value = rateType.value = "";
    tax.value = "0";
    $("early").checked = $("top-up").checked = false;
    expanded = false;
    render();
});
sort.addEventListener("change", render);
more.addEventListener("click", () => {
    expanded = !expanded;
    renderCards();
    if (!expanded) $("deposit-count").scrollIntoView({ block: "start" });
});
list.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.openDeposit) openDetails([button.dataset.openDeposit]);
    const id = button.dataset.compareDeposit;
    if (!id) return;
    if (selected.has(id)) selected.delete(id);
    else if (selected.size < 2) selected.add(id);
    syncSelection();
});
$("clear-deposits").addEventListener("click", () => {
    selected.clear();
    syncSelection();
});
$("compare-deposits").addEventListener("click", () => openDetails([...selected]));
$("close-details").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
});
$("retry").addEventListener("click", loadDeposits);
onLanguageChange(() => {
    updateTerms();
    render();
    if (dialog.open) openDetails(openIds);
});

delete $("status").dataset.i18n;
updateFilters();
loadDeposits();
