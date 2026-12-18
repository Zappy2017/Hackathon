import { getLoans } from "../api.js";
import { showOfferLogos } from "../core/bankLogo.js";
import { bindCompareButtons } from "../core/compare.js";
import { categoryLabel, onLanguageChange, t } from "../core/i18n.js";
import { formatAmount, formatBoolean, formatCount, formatMonths } from "../core/formatting.js";
import { bindMoneyInputs } from "../core/moneyInput.js";
import { bindCurrencyEquivalent } from "../core/currencyEquivalent.js";
import { prepareLoans, rankLoans, loanScenario } from "./loanEngine.js";
import { bindSimulator } from "../core/rateSimulator.js";
import { costRateInfo, offerCard, renderDetails } from "./loanResults.js";

const $ = (id) => document.getElementById(id);
const form = $("loan-form");
const amount = $("loan-amount");
const term = $("loan-years");
const amountRange = $("loan-amount-range");
const termRange = $("loan-years-range");
const currency = $("loan-currency");
const unit = $("loan-unit");
const type = $("loan-type");
const sort = $("loan-sort");
const totalOption = $("loan-total-label");
const more = $("more-offers");
const list = $("ranked-offers");
const syncCompareButtons = bindCompareButtons(list, "loan");
const dialog = $("loan-details");
const status = $("loan-api-status");
const extraInputs = [...form.querySelectorAll(".loan-options input")];
const filters = [...form.querySelectorAll(".loan-options select, .loan-options input")];
const currencyInputs = [amount, ...extraInputs];
const money = bindMoneyInputs(amount, amountRange, () => t("calculator.invalid"), extraInputs);
const showEquivalent = bindCurrencyEquivalent($("currency-equivalent"));
const savedAmounts = new Map();
let previousCurrency = "MKD";
let loans = [];
let state = "loading";
let expanded = false;
let input;
let ranked = [];

function options(select, values, label, all = true) {
    const previous = select.value;
    const items = [...new Set(values.filter(Boolean))];
    select.replaceChildren(...items.map((value) => new Option(label(value), value)));
    if (all) select.prepend(new Option(t("finder.any"), ""));
    select.value = items.includes(previous) ? previous : (select.options[0]?.value ?? "");
}

function shortLoanType(value) {
    const label = categoryLabel(value);
    for (const key of ["consumer", "specific", "pensioners"]) {
        if (label === t(`category.${key}`)) return t(`finder.${key}`);
    }
    return label;
}

function localizeFilters() {
    options(
        type,
        loans.map((loan) => loan.loanTypeDescription),
        shortLoanType
    );
    options(
        $("loan-rate-type"),
        loans.map((loan) => loan.interesetRateTypeDescription),
        categoryLabel
    );
    options(
        $("loan-income-type"),
        loans.map((loan) => loan.incomeTypeDescription),
        categoryLabel
    );
    for (const id of ["loan-secured", "loan-fx"]) {
        options($(id), ["true", "false"], (value) => formatBoolean(value === "true"));
    }
}

// A currency change switches between separate amounts. It is not an FX conversion.
function updateCurrency() {
    const code = currency.value;
    if (code !== previousCurrency) {
        savedAmounts.set(
            previousCurrency,
            currencyInputs.map((field) => field.value)
        );
        const saved = savedAmounts.get(code) ?? [code === "MKD" ? "1000000" : "20000"];
        currencyInputs.forEach((field, i) => {
            field.value = saved[i] ?? "";
        });
        previousCurrency = code;
    }
    const step = code === "MKD" ? 10000 : 100;
    amountRange.min = step;
    amountRange.step = step;
    // Keep the slider precise for everyday loans. Larger amounts secured
    // by deposits are still available by typing or filtering for collateral.
    const matches = loans.filter(
        (loan) => loan.currency === code && (!type.value || loan.loanTypeDescription === type.value)
    );
    const unsecured = matches.filter((loan) => loan.isLoanSecured === false);
    const range = unsecured.length && $("loan-secured").value !== "true" ? unsecured : matches;
    amountRange.max = Math.max(step, ...range.map((loan) => loan.maxAmount));
    money.refresh();
    extraInputs.forEach((field) => {
        field.placeholder = code;
    });
}

function readInput() {
    return {
        priority: sort.querySelector("input:checked").value,
        amount: money.value(amount),
        months: Math.round(term.valueAsNumber * Number(unit.value)),
        currency: currency.value,
        type: type.value,
        rateType: $("loan-rate-type").value,
        incomeType: $("loan-income-type").value,
        secured: $("loan-secured").value,
        fx: $("loan-fx").value,
        income: money.value($("loan-income")),
        limit: money.value($("loan-limit")),
        upfront: money.value($("loan-upfront-fee")),
        monthly: money.value($("loan-monthly-fee")),
    };
}

function renderCards() {
    const visible = expanded ? ranked : ranked.slice(0, 3);
    list.innerHTML = visible.map((offer, i) => offerCard(offer, i + 1)).join("");
    showOfferLogos(list);
    list.querySelectorAll(".rate-simulator").forEach((panel, i) =>
        bindSimulator(panel, visible[i], input, loanScenario)
    );
    more.hidden = ranked.length <= 3;
    more.textContent = expanded ? t("finder.less") : t("finder.all", { count: ranked.length });
    more.setAttribute("aria-expanded", String(expanded));
    syncCompareButtons();
}

function hasScheduledTotals() {
    return ranked.some((offer) => offer.total !== null);
}

function render() {
    input = readInput();
    const error = !form.checkValidity();
    const ready = state === "ready" && !error;
    $("loan-error").textContent = error ? t("calculator.invalid") : "";
    const count = filters.filter((field) => field.value !== "").length;
    $("filter-count").textContent = count ? `(${count})` : "";
    for (const field of [amount, term, ...extraInputs]) {
        field.setAttribute("aria-invalid", String(!field.validity.valid));
    }
    showEquivalent(input.currency, amount.validity.valid ? input.amount : null);
    if (amount.validity.valid)
        amountRange.setAttribute("aria-valuetext", formatAmount(input.amount, input.currency));
    if (term.validity.valid) termRange.setAttribute("aria-valuetext", formatMonths(input.months));

    ranked = ready ? rankLoans(loans, input, input.priority) : [];
    $("loan-offer-count").textContent = ready
        ? `${formatCount("finder.count", ranked.length)} (${input.currency})`
        : t("finder.results");
    const onlyIllustrations =
        !hasScheduledTotals() && ranked.some((offer) => offer.nominalTotal !== null);
    totalOption.textContent = t(onlyIllustrations ? "finder.preferNominal" : "finder.preferTotal");
    sort.disabled = !ranked.length;
    status.textContent = "";
    if (state === "loading") status.textContent = t("calculator.loadingStatus");
    else if (state === "error") status.textContent = t("calculator.error");
    else if (ready && !ranked.length) status.textContent = t("finder.noMatch");
    $("loan-api-retry").hidden = state !== "error";
    $("loan-source").hidden = !ready;
    renderCards();
}

function openDetails(id) {
    const index = ranked.findIndex((offer) => offer.loan.id === id);
    if (index === -1) return;
    renderDetails(ranked[index], input, index + 1, input.priority, hasScheduledTotals());
    bindSimulator(
        dialog.querySelector(".rate-simulator"),
        ranked[index],
        input,
        loanScenario,
        list.children[index].querySelector(".rate-simulator")
    );
    dialog.dataset.loanId = id;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
}

async function loadLoans() {
    state = "loading";
    render();
    try {
        const response = await getLoans();
        const rows = Array.isArray(response) ? response : response?.data;
        if (response?.isSuccess === false || !Array.isArray(rows))
            throw new Error("Invalid loan response");
        loans = prepareLoans(rows);
        if (rows.length && !loans.length) throw new Error("No usable loan records");
        localizeFilters();
        const consumer = loans.find((loan) =>
            /ненаменски|general.purpose/i.test(loan.loanTypeDescription)
        );
        if (consumer) type.value = consumer.loanTypeDescription;
        options(
            currency,
            loans.length ? loans.map((loan) => loan.currency) : ["MKD"],
            (value) => value,
            false
        );
        updateCurrency();
        currency.disabled = type.disabled = !loans.length;
        state = "ready";
    } catch (error) {
        console.error("Could not load loans", error);
        state = "error";
    }
    render();
}

form.addEventListener("submit", (event) => event.preventDefault());
function changeField(field) {
    if (field === termRange) term.value = termRange.value;
    if (field === term && term.value) termRange.value = term.value;
    if (field === currency || field === type || field === $("loan-secured")) updateCurrency();
    if (field === unit) {
        const years = unit.value === "12";
        term.max = termRange.max = years ? 30 : 360;
        term.min = years ? 0.08 : 1;
        term.step = years ? "any" : 1;
        if (input.months > 0) {
            term.value = Number((input.months / Number(unit.value)).toFixed(2));
            termRange.value = term.value;
        }
    }
    expanded = false;
    render();
}
form.addEventListener("input", (event) => {
    if (event.target.tagName === "INPUT") changeField(event.target);
});
form.addEventListener("change", (event) => {
    if (event.target.tagName === "SELECT") changeField(event.target);
});

$("reset-filters").addEventListener("click", () => {
    filters.forEach((field) => {
        field.value = "";
    });
    updateCurrency();
    expanded = false;
    render();
});
$("cost-priority").insertAdjacentHTML("beforeend", costRateInfo("priority"));
sort.addEventListener("change", render);
more.addEventListener("click", () => {
    expanded = !expanded;
    renderCards();
    if (!expanded) $("loan-offer-count").scrollIntoView({ block: "start" });
});
$("loan-api-retry").addEventListener("click", loadLoans);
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
list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-open-loan]");
    if (button) openDetails(button.dataset.openLoan);
});
onLanguageChange(() => {
    localizeFilters();
    render();
    if (dialog.open) openDetails(dialog.dataset.loanId);
});

delete status.dataset.i18n;
localizeFilters();
loadLoans();
