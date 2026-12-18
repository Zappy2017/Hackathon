import { getDeposits } from "../api.js";
import { showOfferLogos } from "../core/bankLogo.js";
import { bindCompareButtons } from "../core/compare.js";
import { categoryLabel, onLanguageChange, t } from "../core/i18n.js";
import { formatAmount, formatCount, formatMonths } from "../core/formatting.js";
import { bindMoneyInputs } from "../core/moneyInput.js";
import { bindCurrencyEquivalent } from "../core/currencyEquivalent.js";
import {
    depositRows,
    depositTerms,
    prepareDeposits,
    rankDeposits,
    depositScenario,
} from "./depositEngine.js";
import { bindSimulator } from "../core/rateSimulator.js";
import { depositCard, renderDepositDetails } from "./depositResults.js";

const $ = (id) => document.getElementById(id);
const form = $("form");
const amount = $("amount");
const amountRange = $("amount-range");
const currency = $("currency");
const money = bindMoneyInputs(amount, amountRange, () => t("deposit.invalid"));
const showEquivalent = bindCurrencyEquivalent($("currency-equivalent"));
const term = $("deposit-term");
const unit = $("deposit-unit");
const termOptions = $("term-options");
const termMonths = $("term-months");
const termRange = $("term");
const tax = $("tax");
const bank = $("bank");
const rateType = $("rate-type");
const sort = $("deposit-sort");
const list = $("ranked-offers");
const more = $("more-offers");
const dialog = $("deposit-details");
const syncCompareButtons = bindCompareButtons(list, "deposit");
const amounts = new Map();
let previousCurrency = "MKD";
let state = "loading";
let deposits = [];
let terms = [];
let ranked = [];
let expanded = false;
let input;

function options(select, values, label, any = false) {
    const previous = select.value;
    const items = [...new Set(values.filter(Boolean))];
    select.replaceChildren(...items.map((value) => new Option(label(value), value)));
    if (any) select.prepend(new Option(t("finder.any"), ""));
    select.value = items.map(String).includes(previous)
        ? previous
        : (select.options[0]?.value ?? "");
}

function updateFilters() {
    const months = selectedMonths();
    const available = deposits.filter((d) => d.currency === currency.value && d.months === months);
    options(
        bank,
        available.map((d) => d.bank).sort((a, b) => a.localeCompare(b)),
        String,
        true
    );
    options(
        rateType,
        available.map((d) => d.rateType),
        categoryLabel,
        true
    );
}

function termValue(months) {
    return Number((months / Number(unit.value)).toFixed(2));
}

// A displayed fraction of a year always maps back to the bank's exact month count.
function selectedMonths() {
    const value = term.valueAsNumber;
    return terms.find((months) => termValue(months) === value);
}

function updateTermOptions() {
    termOptions.replaceChildren(
        ...terms.map((period) => new Option(formatMonths(period), termValue(period)))
    );
}

function displayTerm(months) {
    term.step = unit.value === "12" ? "any" : "1";
    updateTermOptions();
    term.value = months ? termValue(months) : "";
}

function updateTerms() {
    const previous = selectedMonths();
    terms = depositTerms(deposits, currency.value);
    const months = terms.includes(previous) ? previous : terms.includes(12) ? 12 : terms[0];
    term.disabled = unit.disabled = !terms.length;
    termRange.max = Math.max(0, terms.length - 1);
    termRange.disabled = terms.length < 2;
    displayTerm(months);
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
    amountRange.max = denars ? 1000000 : 50000;
    money.refresh();
    updateTerms();
}

function renderCards() {
    const visible = expanded ? ranked : ranked.slice(0, 3);
    list.innerHTML = visible.map((offer, i) => depositCard(offer, i + 1)).join("");
    showOfferLogos(list);
    list.querySelectorAll(".rate-simulator").forEach((panel, i) =>
        bindSimulator(panel, visible[i], input, depositScenario)
    );
    more.hidden = ranked.length <= 3;
    more.textContent = expanded ? t("finder.less") : t("finder.all", { count: ranked.length });
    more.setAttribute("aria-expanded", String(expanded));
    syncCompareButtons();
}

function render() {
    input = {
        priority: sort.querySelector("input:checked").value,
        currency: currency.value,
        amount: money.value(amount),
        months: selectedMonths(),
        tax: tax.valueAsNumber,
        bank: bank.value,
        rateType: rateType.value,
        early: $("early").checked,
        topUp: $("top-up").checked,
    };
    const termError = terms.length && !input.months ? t("deposit.invalidTerm") : "";
    term.setCustomValidity(termError);
    unit.options[0].textContent = t(input.months === 12 ? "finder.year" : "finder.years");
    unit.options[1].textContent = t(input.months === 1 ? "finder.month" : "finder.months");
    const valid = form.checkValidity();
    const ready = state === "ready" && valid;
    $("error").textContent = valid ? "" : termError || t("deposit.invalid");
    for (const field of [amount, term, tax])
        field.setAttribute("aria-invalid", String(!field.validity.valid));
    showEquivalent(input.currency, amount.validity.valid ? input.amount : null);
    if (amount.validity.valid)
        amountRange.setAttribute("aria-valuetext", formatAmount(input.amount, input.currency));
    const duration = input.months ? formatMonths(input.months) : "";
    termMonths.hidden = !input.months || unit.value !== "12";
    termMonths.textContent = termMonths.hidden ? "" : duration;
    if (input.months) {
        termRange.value = terms.indexOf(input.months);
        termRange.setAttribute("aria-valuetext", duration);
    }
    const count = [input.bank, input.rateType, input.tax, input.early, input.topUp].filter(
        Boolean
    ).length;
    $("filter-count").textContent = count ? `(${count})` : "";

    ranked = ready ? rankDeposits(deposits, input, input.priority) : [];
    $("deposit-count").textContent = ready
        ? `${formatCount("finder.count", ranked.length)} (${input.currency})`
        : t("finder.results");
    sort.disabled = !ranked.length;
    const status = $("status");
    status.textContent = "";
    if (state === "loading") status.textContent = t("calculator.loadingStatus");
    else if (state === "error") status.textContent = t("calculator.error");
    else if (ready && !ranked.length) status.textContent = t("finder.noMatch");
    $("retry").hidden = state !== "error";
    $("deposit-source").hidden = !ranked.length;
    $("deposit-priority").hidden =
        input.priority !== "earnings" ||
        !ranked.some((o) => o.conditional) ||
        !ranked.some((o) => !o.conditional);
    renderCards();
}

function openDetails(id) {
    const index = ranked.findIndex((offer) => offer.deposit.id === id);
    if (index === -1) return;
    renderDepositDetails(ranked[index], input, index + 1, input.priority);
    bindSimulator(
        dialog.querySelector(".rate-simulator"),
        ranked[index],
        input,
        depositScenario,
        list.children[index].querySelector(".rate-simulator")
    );
    dialog.dataset.depositId = id;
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
    if (target === termRange) term.value = termValue(terms[termRange.valueAsNumber]);
    if ((target === termRange || target === term) && selectedMonths()) updateFilters();
    expanded = false;
    render();
});
form.addEventListener("change", ({ target }) => {
    if (target.tagName !== "SELECT") return;
    if (target === currency) updateCurrency();
    if (target === unit) displayTerm(input.months);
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
    const button = event.target.closest("[data-open-deposit]");
    if (button) openDetails(button.dataset.openDeposit);
});
$("close-details").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
    )
        dialog.close();
});
$("retry").addEventListener("click", loadDeposits);
onLanguageChange(() => {
    updateTermOptions();
    updateFilters();
    render();
    if (dialog.open) openDetails(dialog.dataset.depositId);
});

delete $("status").dataset.i18n;
updateFilters();
loadDeposits();
