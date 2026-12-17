import { categoryLabel, t } from "../../core/i18n.js";

import {
    formatCurrency,
    formatMonths,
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
                            <th>${t("compare.feature")}</th>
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
            title: t("compare.rates"),
            icon: "fa-solid fa-percent",
            rows: [
                {
                    label: t("loan.nominalRate"),
                    field: "nominalInterestRate",
                    formatter: (value) => formatPercentage(value),
                },
                {
                    label: t("loan.totalCost"),
                    field: "totalCostRate",
                    formatter: (value) => formatPercentage(value),
                },
                {
                    label: t("loan.rateType"),
                    field: "interesetRateTypeDescription",
                    formatter: (value) => escapeHTML(categoryLabel(value) || t("common.noData")),
                },
            ],
        },
        {
            title: t("compare.terms"),
            icon: "fa-solid fa-file-contract",
            rows: [
                {
                    label: t("loan.maxAmount"),
                    field: "maxAmount",
                    formatter: (value, loan) => escapeHTML(formatAmount(value, loan.currencyDescription)),
                },
                {
                    label: t("loan.maxTerm"),
                    field: "deadlineMonths",
                    formatter: (value) => formatMonths(value),
                },
                {
                    label: t("common.currency"),
                    field: "currencyDescription",
                    formatter: (value) => escapeHTML(formatCurrency(value) || t("common.noData")),
                },
                {
                    label: t("loan.isSecured"),
                    field: "isLoanSecured",
                    formatter: (value) => formatBoolean(value),
                },
                {
                    label: t("loan.incomeType"),
                    field: "incomeTypeDescription",
                    formatter: (value) => escapeHTML(categoryLabel(value) || t("common.noData")),
                },
                {
                    label: t("loan.fxClause"),
                    field: "foreignExchangeClause",
                    formatter: (value) => typeof value === "boolean"
                        ? formatBoolean(value)
                        : escapeHTML(value || t("common.noData")),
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
