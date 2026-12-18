import { categoryLabel, t } from "../../core/i18n.js";
import {
    formatCurrency,
    formatMonths,
    formatAmount,
    formatPercentage,
    formatBoolean,
} from "../../core/formatting.js";
import { escapeHTML } from "../../core/helpers.js";
import { depositLabels, depositMinimum, depositTerm } from "../deposits.js";

function renderComparisonSection(title, icon, rows, first, second) {
    const tableRows = rows
        .map(
            ([label, format]) => `
            <tr>
                <td>${t(label)}</td>
                <td>${escapeHTML(format(first))}</td>
                <td>${escapeHTML(format(second))}</td>
            </tr>
        `
        )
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
                            <th>${escapeHTML(first.bankDescription)}</th>
                            <th>${escapeHTML(second.bankDescription)}</th>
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

export function renderSections(container, first, second, isDeposit) {
    const rates = [
        ["loan.nominalRate", (product) => formatPercentage(product.nominalInterestRate)],
    ];
    if (!isDeposit) {
        rates.push(["loan.totalCost", (loan) => formatPercentage(loan.totalCostRate)]);
    }
    rates.push([
        "loan.rateType",
        (product) =>
            categoryLabel(
                product.interesetRateTypeDescription ?? product.interestRateTypeDescription
            ) || t("common.noData"),
    ]);

    const currency = [
        "common.currency",
        (product) => formatCurrency(product.currencyDescription) || t("common.noData"),
    ];
    const terms = isDeposit
        ? [
              ["deposit.minimum", depositMinimum],
              ["deposit.term", depositTerm],
              currency,
              ["bank.sightDeposit", (deposit) => formatBoolean(deposit.isSightDeposit)],
          ]
        : [
              ["loan.maxAmount", (loan) => formatAmount(loan.maxAmount, loan.currencyDescription)],
              ["loan.maxTerm", (loan) => formatMonths(loan.deadlineMonths)],
              currency,
              ["loan.isSecured", (loan) => formatBoolean(loan.isLoanSecured)],
              [
                  "loan.incomeType",
                  (loan) => categoryLabel(loan.incomeTypeDescription) || t("common.noData"),
              ],
              [
                  "loan.fxClause",
                  ({ foreignExchangeClause }) =>
                      typeof foreignExchangeClause === "boolean"
                          ? formatBoolean(foreignExchangeClause)
                          : foreignExchangeClause || t("common.noData"),
              ],
          ];

    const termsTitle = isDeposit ? depositLabels().terms : t("compare.terms");
    container.innerHTML =
        renderComparisonSection(t("compare.rates"), "fa-solid fa-percent", rates, first, second) +
        renderComparisonSection(termsTitle, "fa-solid fa-file-contract", terms, first, second);
}
