"use strict";

import {
    formatNumber,
    formatAmount,
    formatPercentage,
    formatBoolean,
} from "../../core/formatting.js";

import { escapeHTML } from "../../core/helpers.js";

function renderComparisonSection(title, icon, rows, loan1, loan2) {
    const tableRows = rows
        .map((row) => {
            const value1 = row.formatter(loan1[row.field], loan1);
            const value2 = row.formatter(loan2[row.field], loan2);

            return `
                <tr>
                    <td>${row.label}</td>
                    <td>${value1}</td>
                    <td>${value2}</td>
                </tr>
            `;
        })
        .join("");

    return `
        <section class="comparison-section">
            <div class="section-heading">
                <span class="section-icon">
                    <i class="${icon}"></i>
                </span>

                <h2>${title}</h2>
            </div>

            <div class="comparison-table-wrapper">
                <table class="comparison-table">
                    <thead>
                        <tr>
                            <th>Карактеристика</th>
                            <th>${escapeHTML(loan1.bankDescription)}</th>
                            <th>${escapeHTML(loan2.bankDescription)}</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${tableRows}
                    </tbody>
                </table>
            </div>
        </section>
    `;
}

export function renderSections(container, loan1, loan2) {
    const sections = [
        {
            title: "Каматни стапки",
            icon: "fa-solid fa-percent",
            rows: [
                {
                    label: "Номинална каматна стапка",
                    field: "nominalInterestRate",
                    formatter: (value) => formatPercentage(value),
                },
                {
                    label: "Стапка на вкупни трошоци (СВТ)",
                    field: "totalCostRate",
                    formatter: (value) => formatPercentage(value),
                },
                {
                    label: "Тип на каматна стапка",
                    field: "interesetRateTypeDescription",
                    formatter: (value) => escapeHTML(value || "Нема податок"),
                },
            ],
        },
        {
            title: "Услови на кредитот",
            icon: "fa-solid fa-file-contract",
            rows: [
                {
                    label: "Максимален износ",
                    field: "maxAmount",
                    formatter: (value, loan) => formatAmount(value, loan.currencyDescription),
                },
                {
                    label: "Максимален рок",
                    field: "deadlineMonths",
                    formatter: (value) =>
                        value !== null && value !== undefined && value !== ""
                            ? `${formatNumber(value)} месеци`
                            : "Нема податок",
                },
                {
                    label: "Валута",
                    field: "currencyDescription",
                    formatter: (value) => escapeHTML(value || "Нема податок"),
                },
                {
                    label: "Обезбеден кредит",
                    field: "isLoanSecured",
                    formatter: (value) => formatBoolean(value),
                },
                {
                    label: "Приходен тип",
                    field: "incomeTypeDescription",
                    formatter: (value) => escapeHTML(value || "Нема податок"),
                },
                {
                    label: "Девизна клаузула",
                    field: "foreignExchangeClause",
                    formatter: (value) => escapeHTML(value || "Нема податок"),
                },
            ],
        },
    ];

    container.innerHTML = sections
        .map((section) =>
            renderComparisonSection(section.title, section.icon, section.rows, loan1, loan2)
        )
        .join("");
}
