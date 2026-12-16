import { getCurrencies, getDepositDeadlineMonths, getDeposits } from "../api.js";

const $ = (id) => document.getElementById(id);
const format = new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});
const whole = new Intl.NumberFormat("de-DE");

let months = [],
    deposits = [],
    offers = [],
    rows = [];
let limits,
    requestId = 0;

const currencyName = () => $("currency").selectedOptions[0]?.textContent ?? "";
const money = (value) => `${format.format(value)} ${currencyName()}`;
const term = () => months[Number($("term").value)];
const amount = () => Number($("amount").value);
const validAmount = () => limits && amount() >= limits.min && amount() <= limits.max;
const selected = () => offers.find((o) => o.id === $("offer").value);
// Accepts a plain array, { data: [...] } or a paged { data: { items: [...] } }
const list = (response) => {
    if (response?.isSuccess === false) {
        throw new Error(response.message || "API request failed.");
    }
    const data = response?.data ?? response;
    const array = Array.isArray(data)
        ? data
        : ["items", "data", "results", "records"].map((key) => data?.[key]).find(Array.isArray);
    if (!array)
        throw new Error(`Unexpected API response: ${JSON.stringify(response).slice(0, 200)}`);
    return array;
};
// First existing field, ignoring upper/lower case
const pick = (object, ...keys) => {
    const fields = Object.fromEntries(
        Object.entries(object ?? {}).map(([k, v]) => [k.toLowerCase(), v])
    );
    return keys.map((key) => fields[key.toLowerCase()]).find((v) => v !== undefined && v !== null);
};

function message(option, status = "") {
    $("offer").replaceChildren(new Option(option, ""));
    $("offer").disabled = true;
    $("offer-hint").textContent = "";
    $("details").textContent = "";
    $("status").textContent = status;
}

function calculate() {
    const tax = $("tax").value === "" ? NaN : Number($("tax").value);
    const valid = validAmount() && tax >= 0 && tax <= 100;
    const offer = selected();

    $("error").textContent =
        !limits || valid ? "" : "Проверете ги внесените вредности и дозволените опсези.";
    rows = [];
    $("schedule").replaceChildren();
    $("csv").disabled = true;

    if (!valid || !offer) {
        ["total", "profit", "rate", "interest", "taxed", "principal"].forEach(
            (id) => ($(id).textContent = "—")
        );
        return;
    }

    // Simple interest, paid at the end of the term
    const monthly = (amount() * offer.rate) / 1200;
    const gross = monthly * offer.months;
    const taxed = (gross * tax) / 100;

    $("total").textContent = money(amount() + gross - taxed);
    $("profit").textContent = money(gross - taxed);
    $("rate").textContent = `${format.format(offer.rate)}%`;
    $("interest").textContent = money(gross);
    $("taxed").textContent = money(taxed);
    $("principal").textContent = money(amount());

    rows = Array.from({ length: offer.months }, (_, i) => [
        i + 1,
        monthly,
        monthly * (i + 1),
        amount() + monthly * (i + 1),
    ]);
    rows.forEach(([month, ...values]) => {
        const line = $("schedule").insertRow();
        [month, ...values.map((v) => format.format(v))].forEach(
            (v) => (line.insertCell().textContent = v)
        );
    });
    $("csv").disabled = false;
}

function showDetails() {
    const offer = selected();
    $("details").replaceChildren();
    if (!offer) return;

    $("details").textContent = [
        offer.rateType && `Тип на стапка: ${offer.rateType}.`,
        offer.max > 0 && `Максимум: ${money(offer.max)}.`,
        offer.extra,
    ]
        .filter(Boolean)
        .join(" ");

    if (/^https?:\/\//i.test(offer.url)) {
        const link = Object.assign(document.createElement("a"), {
            href: offer.url,
            target: "_blank",
            rel: "noopener noreferrer",
            textContent: "Повеќе за понудата",
        });
        $("details").append(document.createElement("br"), link);
    }
}

function updateOffers() {
    const previous = $("offer").value;
    offers = validAmount() ? deposits.filter((d) => !(d.max > 0 && amount() > d.max)) : [];

    if (!offers.length) {
        message("Нема соодветна понуда", "Нема понуда за избраниот износ, валута и рок.");
    } else {
        $("offer").replaceChildren(
            ...offers.map((o) => new Option(`${o.bank} — ${format.format(o.rate)}%`, o.id))
        );
        if (offers.some((o) => o.id === previous)) $("offer").value = previous;
        $("offer").disabled = false;
        $("offer-hint").textContent = `${offers.length} достапни понуди`;
        $("status").textContent = "Понудите се од Народната банка и може да се променат.";
        showDetails();
    }
    calculate();
}

function fail(error) {
    console.error(error);
    message(
        "Понудите не се достапни",
        `Понудите не можеа да се вчитаат. Обидете се повторно. (${error.message})`
    );
    $("retry").hidden = false;
    calculate();
}

async function loadDeposits() {
    const current = ++requestId;
    const selectedTerm = term();
    deposits = [];
    offers = [];
    $("retry").hidden = true;
    message("Се вчитуваат понуди...");
    calculate();

    try {
        const response = await getDeposits({
            CurrencyId: $("currency").value,
            DeadlineMonths: selectedTerm,
            IsSightDeposit: false,
            Page: 1,
            PageSize: 100,
        });
        if (current !== requestId) return; // a newer request replaced this one

        deposits = list(response)
            .map((d, i) => ({
                id: String(pick(d, "depositId", "id") ?? i),
                bank: pick(d, "bankDescription", "bankName", "bank") ?? "Банка",
                months: Number(pick(d, "deadlineMonths", "months")),
                rate: Number(pick(d, "nominalInterestRate", "interestRate") ?? NaN),
                max: Number(pick(d, "maxAmount") ?? 0),
                rateType: pick(d, "interesetRateTypeDescription", "interestRateTypeDescription"),
                extra: pick(d, "additionalData"),
                url: pick(d, "urlDeposit", "urlLoan", "url", "link"),
                sight: String(pick(d, "isSightDeposit")).toLowerCase() === "true",
            }))
            .filter((d) => d.rate >= 0 && d.months === selectedTerm && !d.sight)
            .sort((a, b) => b.rate - a.rate || a.bank.localeCompare(b.bank));
        updateOffers();
    } catch (error) {
        if (current === requestId) fail(error);
    }
}

function applyCurrency() {
    const name = currencyName();
    // Amount limits per currency; adjust as needed
    limits = /МКД|MKD/i.test(name)
        ? { min: 10000, max: 10000000, step: 10000, start: 100000 }
        : { min: 100, max: 200000, step: 100, start: 5000 };

    Object.assign($("amount-range"), {
        min: limits.min,
        max: limits.max,
        step: limits.step,
        value: limits.start,
    });
    $("amount").value = limits.start;
    $("amount-unit").textContent = $("amount-hint").textContent = name;
    $("amount-range-min").textContent = `${whole.format(limits.min)} ${name}`;
    $("amount-range-max").textContent = `${whole.format(limits.max)} ${name}`;
}

const showTerm = () => ($("term-hint").textContent = `${term()} месеци`);

async function init() {
    $("retry").hidden = true;
    try {
        const [currencyResponse, monthResponse] = await Promise.all([
            getCurrencies({ isActive: true }),
            getDepositDeadlineMonths(),
        ]);
        const currencies = list(currencyResponse);
        months = [
            ...new Set(
                list(monthResponse)
                    .map((m) =>
                        parseInt(
                            typeof m === "object"
                                ? pick(m, "deadlineMonths", "months", "value", "description")
                                : m,
                            10
                        )
                    )
                    .filter((m) => m > 0)
            ),
        ].sort((a, b) => a - b);
        if (!currencies.length || !months.length) throw new Error("Empty API response.");

        const options = currencies.map((c) => ({
            id: pick(c, "currencyId", "id"),
            name: pick(c, "description", "iso", "name") ?? "—",
        }));
        $("currency").replaceChildren(...options.map((c) => new Option(c.name, c.id)));
        const mkd = options.find((c) => /МКД|MKD/i.test(c.name));
        if (mkd) $("currency").value = String(mkd.id);
        $("currency").disabled = false;

        Object.assign($("term"), { min: 0, max: months.length - 1, step: 1 });
        $("term").value = Math.max(0, months.indexOf(12));
        $("term-min").textContent = `${months[0]} месеци`;
        $("term-max").textContent = `${months.at(-1)} месеци`;

        applyCurrency();
        showTerm();
        await loadDeposits();
    } catch (error) {
        fail(error);
    }
}

$("amount").addEventListener("input", () => {
    $("amount-range").value = $("amount").value;
    if (months.length) updateOffers();
});
$("amount-range").addEventListener("input", () => {
    $("amount").value = $("amount-range").value;
    updateOffers();
});
$("term").addEventListener("input", showTerm);
$("term").addEventListener("change", loadDeposits);
$("currency").addEventListener("change", () => {
    applyCurrency();
    loadDeposits();
});
$("tax").addEventListener("input", calculate);
$("offer").addEventListener("change", () => {
    showDetails();
    calculate();
});
$("retry").addEventListener("click", () => (months.length ? loadDeposits() : init()));
$("form").addEventListener("submit", (event) => event.preventDefault());
$("csv").addEventListener("click", () => {
    const lines = [
        `Банка;${selected().bank}`,
        `Стапка;${selected().rate}`,
        "",
        "Месец;Камата во месецот;Натрупана камата;Состојба",
        ...rows.map(([month, ...values]) => [month, ...values.map((v) => v.toFixed(2))].join(";")),
    ];
    const url = URL.createObjectURL(
        new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" })
    );
    Object.assign(document.createElement("a"), { href: url, download: "plan-depozit.csv" }).click();
    URL.revokeObjectURL(url);
});

init();
