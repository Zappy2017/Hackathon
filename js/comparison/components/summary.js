"use strict";

import { formatPercentage } from "../../core/formatting.js";
import { getNumericValue, escapeHTML } from "../../core/helpers.js";

export function renderSummary(container, loan1, loan2) {
    const comparisons = [
        {
            title: "Номинална каматна стапка",
            value1: loan1.nominalInterestRate,
            value2: loan2.nominalInterestRate,
            formatter: formatPercentage,
        },
        {
            title: "Стапка на вкупни трошоци (СВТ)",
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

                        <span class="summary-vs">VS</span>

                        <span class="${secondIsBetter ? "better-value" : ""}">
                            ${item.formatter(item.value2)}
                        </span>
                    </div>

                    <p class="summary-note">
                        ${
                            firstIsBetter
                                ? `Пониска стапка кај ${escapeHTML(loan1.bankDescription)}`
                                : secondIsBetter
                                  ? `Пониска стапка кај ${escapeHTML(loan2.bankDescription)}`
                                  : value1 !== null && value2 !== null
                                    ? "Двете банки имаат иста стапка."
                                    : "Нема доволно податоци за споредба."
                        }
                    </p>
                </div>
            `;
        })
        .join("");
}
