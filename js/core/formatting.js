import { getLocale, language, t } from "./i18n.js";
import { getNumericValue } from "./helpers.js";

// Use a decimal comma when the browser lacks Macedonian or Albanian locale data.
const numberFormats = new Map();
const pluralRules = new Map();

function formatDecimal(value, minDigits, maxDigits, locale) {
    const number = getNumericValue(value);
    if (number === null) return t("common.noData");

    const key = `${locale}:${minDigits}:${maxDigits}`;
    if (!numberFormats.has(key)) {
        numberFormats.set(
            key,
            new Intl.NumberFormat([locale, "de-DE"], {
                useGrouping: "always",
                minimumFractionDigits: minDigits,
                maximumFractionDigits: maxDigits,
            })
        );
    }
    return numberFormats.get(key).format(number);
}

export function formatNumber(value, minDigits = 0, maxDigits = 2) {
    return formatDecimal(value, minDigits, maxDigits, getLocale());
}

// Match the calculator inputs for every currency, including after a language change.
export function formatMoneyNumber(value, minDigits = 0, maxDigits = 2) {
    return formatDecimal(value, minDigits, maxDigits, "mk-MK");
}

export function formatCount(key, count, format = formatNumber) {
    if (!pluralRules.has(language)) {
        pluralRules.set(language, new Intl.PluralRules(getLocale()));
    }
    const form = pluralRules.get(language).select(count);
    return t(`${key}.${form}`, { count: format(count) });
}

export function formatMonths(value) {
    const months = getNumericValue(value);
    return months === null ? t("common.noData") : formatCount("common.months", months);
}

const currencyCodes = { МКД: "MKD", ЕУР: "EUR", УСД: "USD" };

export function formatCurrency(value) {
    return language !== "mk" && Object.hasOwn(currencyCodes, value) ? currencyCodes[value] : value;
}

export function formatAmount(value, currency = "", minDigits = 0) {
    if (getNumericValue(value) === null) return t("common.noData");
    return `${formatMoneyNumber(value, minDigits)} ${formatCurrency(currency) ?? ""}`.trim();
}

// The API uses percentage points (e.g. 3.5 already means 3.5%).
export function formatPercentage(value, minDigits = 0) {
    if (getNumericValue(value) === null) return t("common.noData");
    return `${formatNumber(value, minDigits)}%`;
}

export function formatBoolean(value) {
    if (value === true) return t("common.yes");
    if (value === false) return t("common.no");
    return t("common.noData");
}

export function formatDate(value, options) {
    if (!value) return t("common.noData");
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return t("common.noData");

    if (!Intl.DateTimeFormat.supportedLocalesOf(language).length) {
        // Use a numeric month so the fallback never displays a German month name.
        return new Intl.DateTimeFormat("de-DE", {
            year: "numeric",
            day: "numeric",
            ...options,
            month: "numeric",
        }).format(date);
    }
    return new Intl.DateTimeFormat(getLocale(), options).format(date);
}
