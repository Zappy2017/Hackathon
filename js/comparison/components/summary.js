import { t } from "../../core/i18n.js";

import { formatPercentage } from "../../core/formatting.js";
import { getNumericValue, escapeHTML } from "../../core/helpers.js";

export function renderSummary(container, loan1, loan2) {
    const comparisons = [
        {
            title: t("loan.nominalRate"),
            value1: loan1.nominalInterestRate,
            value2: loan2.nominalInterestRate,
            formatter: formatPercentage,
        },
        {
            title: t("loan.totalCost"),
            value1: loan1.totalCostRate,
            value2: loan2.totalCostRate,
            formatter: formatPercentage,
        },
    ];

    container.innerHTML = comparisons
        .map((item) => {
            const value1 = getNumericValue(item.value1);
            const value2 = getNumericValue(item.value2);

            const firstIsBetter = value1 !== null && value2 !== null && value1 < value2;

            const secondIsBetter = value1 !== null && value2 !== null && value2 < value1;

            return `
                <div class="summary-item">
                    <h3>${item.title}</h3>

                    <div class="summary-values">
                        <span class="${firstIsBetter ? "better-value" : ""}">
                            ${item.formatter(item.value1)}
                        </span>

                        <span class="summary-vs">${t("compare.vs")}</span>

                        <span class="${secondIsBetter ? "better-value" : ""}">
                            ${item.formatter(item.value2)}
                        </span>
                    </div>

                    <p class="summary-note">
                        ${
                            firstIsBetter
                                ? escapeHTML(t("compare.lower", { bank: loan1.bankDescription }))
                                : secondIsBetter
                                  ? escapeHTML(t("compare.lower", { bank: loan2.bankDescription }))
                                  : value1 !== null && value2 !== null
                                    ? t("compare.equal")
                                    : t("compare.insufficient")
                        }
                    </p>
                </div>
            `;
        })
        .join("");
}
