import { t } from "../../core/i18n.js";
import { formatPercentage } from "../../core/formatting.js";
import { getNumericValue, escapeHTML } from "../../core/helpers.js";
import { depositLabels } from "../deposits.js";

export function renderSummary(container, first, second, isDeposit) {
    const rates = [["loan.nominalRate", "nominalInterestRate"]];
    if (!isDeposit) rates.push(["loan.totalCost", "totalCostRate"]);

    container.innerHTML = rates
        .map(([label, field]) => {
            const value1 = getNumericValue(first[field]);
            const value2 = getNumericValue(second[field]);
            let better;
            let note;

            if (value1 === null || value2 === null) {
                note = t("compare.insufficient");
            } else if (value1 === value2) {
                note = t("compare.equal");
            } else {
                const firstIsBetter = isDeposit ? value1 > value2 : value1 < value2;
                better = firstIsBetter ? first : second;
                const bank = better.bankDescription;
                note = isDeposit ? depositLabels().higher(bank) : t("compare.lower", { bank });
            }

            return `
            <div class="summary-item">
                <h3>${t(label)}</h3>

                <div class="summary-values">
                    <span class="${better === first ? "better-value" : ""}">
                        ${formatPercentage(value1)}
                    </span>

                    <span class="summary-vs">${t("compare.vs")}</span>

                    <span class="${better === second ? "better-value" : ""}">
                        ${formatPercentage(value2)}
                    </span>
                </div>

                <p class="summary-note">${escapeHTML(note)}</p>
            </div>
        `;
        })
        .join("");
}
