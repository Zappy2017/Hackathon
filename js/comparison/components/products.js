import { categoryLabel, t } from "../../core/i18n.js";
import { formatCurrency } from "../../core/formatting.js";
import { escapeHTML } from "../../core/helpers.js";
import { depositTerm } from "../deposits.js";

export function renderProductCards(container, first, second, isDeposit) {
    container.innerHTML = [first, second]
        .map((product, index) => {
            const description = isDeposit
                ? [depositTerm(product), formatCurrency(product.currencyDescription)]
                      .filter(Boolean)
                      .join(" · ")
                : categoryLabel(product.loanTypeDescription) || t("common.loan");

            return `
            <div class="product-heading">
                <div class="product-info">
                    <span class="product-label">
                        <i class="fa-solid fa-building-columns"></i>
                        ${t("compare.bank", { number: index + 1 })}
                    </span>

                    <h2>${escapeHTML(product.bankDescription)}</h2>
                    <p>${escapeHTML(description)}</p>
                </div>
            </div>
        `;
        })
        .join("");
}
