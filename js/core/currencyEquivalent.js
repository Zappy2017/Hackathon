import { formatAmount, formatDate, formatMoneyNumber } from "./formatting.js";
import { t } from "./i18n.js";

// Dated National Bank rates for offline use, in MKD per unit of foreign currency.
// https://www.nbrm.mk/KLServiceNOV/GetExchangeRate?StartDate=17.12.2026&EndDate=17.12.2026&format=json
const fallback = {
    EUR: { date: "2026-12-17", rate: 61.5923 },
    USD: { date: "2026-12-17", rate: 57.5414 },
};

async function getQuote(currency) {
    // Request only the public currency pair. The entered amount stays in the browser.
    const response = await fetch(
        `https://api.frankfurter.dev/v2/rate/${currency}/MKD?providers=NBRM`
    );
    if (!response.ok) return fallback[currency];
    const { base, quote, rate, date } = await response.json();
    if (
        base !== currency ||
        quote !== "MKD" ||
        !Number.isFinite(rate) ||
        rate <= 0 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date))
    )
        return fallback[currency];
    return { rate, date };
}

export function bindCurrencyEquivalent(output) {
    const value = document.createElement("strong");
    const source = document.createElement("span");
    output.replaceChildren(value, " ", source);
    const quotes = new Map();
    let currency, amount;

    function render() {
        const fromDenars = currency === "MKD";
        const base = fromDenars ? "EUR" : currency;
        output.hidden = !Object.hasOwn(fallback, base) || !(amount > 0);
        if (output.hidden) {
            // A hidden description can still be read by assistive technology.
            value.textContent = source.textContent = "";
            source.removeAttribute("title");
            return;
        }
        // MKD and EUR share one quote. Load USD only if it is selected.
        if (!quotes.has(base)) {
            quotes.set(base, fallback[base]);
            getQuote(base)
                .catch(() => fallback[base])
                .then((latest) => {
                    quotes.set(base, latest);
                    render();
                });
        }
        const quote = quotes.get(base);
        const converted = fromDenars ? amount / quote.rate : amount * quote.rate;
        value.textContent = "≈ " + formatAmount(converted, fromDenars ? "EUR" : "MKD", 2);
        const date = formatDate(quote.date, { timeZone: "UTC" });
        source.textContent = t("calculator.rateDate", { date });
        source.title = `1 ${base} = ${formatMoneyNumber(quote.rate, 2, 6)} MKD`;
    }

    return (code, enteredAmount) => {
        currency = code;
        amount = enteredAmount;
        render();
    };
}
