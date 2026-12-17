import { categoryLabel, t } from "../../core/i18n.js";

import { escapeHTML } from "../../core/helpers.js";

export function renderProductCards(container, loan1, loan2) {
    container.innerHTML = `
        <div class="product-heading">
            <div class="product-info">
                <span class="product-label">
                    <i class="fa-solid fa-building-columns"></i>
                    ${t("compare.bank", { number: 1 })}
                </span>

                <h2>${escapeHTML(loan1.bankDescription)}</h2>

                <p>${escapeHTML(categoryLabel(loan1.loanTypeDescription) || t("common.loan"))}</p>
            </div>
        </div>

        <div class="product-heading">
            <div class="product-info">
                <span class="product-label">
                    <i class="fa-solid fa-building-columns"></i>
                    ${t("compare.bank", { number: 2 })}
                </span>

                <h2>${escapeHTML(loan2.bankDescription)}</h2>

                <p>${escapeHTML(categoryLabel(loan2.loanTypeDescription) || t("common.loan"))}</p>
            </div>
        </div>
    `;
}
