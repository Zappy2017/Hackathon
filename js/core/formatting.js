"use strict";

export function formatNumber(value) {
    if (value === null || value === undefined || value === "") {
        return "Нема податок";
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "Нема податок";
    }

    return number.toLocaleString("mk-MK", {
        maximumFractionDigits: 2,
    });
}

export function formatAmount(value, currency = "") {
    if (value === null || value === undefined || value === "") {
        return "Нема податок";
    }

    return `${formatNumber(value)} ${currency}`.trim();
}

export function formatPercentage(value) {
    if (value === null || value === undefined || value === "") {
        return "Нема податок";
    }

    return `${formatNumber(value)}%`;
}

export function formatBoolean(value) {
    if (value === true) return "Да";
    if (value === false) return "Не";

    return "Нема податок";
}

export function formatDate(value) {
    if (!value) return "Нема податок";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Нема податок";
    }

    return date.toLocaleDateString("mk-MK");
}
