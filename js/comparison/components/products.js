"use strict";

import { escapeHTML } from "../../core/helpers.js";

export function renderProductCards(container, loan1, loan2) {
    container.innerHTML = `
        <div class="product-heading">
            <div class="product-info">
                <span class="product-label">
                    <i class="fa-solid fa-building-columns"></i>
                    БАНКА 1
                </span>

                <h2>${escapeHTML(loan1.bankDescription)}</h2>

                <p>${escapeHTML(loan1.loanTypeDescription || "Станбен кредит")}</p>
            </div>
        </div>

        <div class="product-heading">
            <div class="product-info">
                <span class="product-label">
                    <i class="fa-solid fa-building-columns"></i>
                    БАНКА 2
                </span>

                <h2>${escapeHTML(loan2.bankDescription)}</h2>

                <p>${escapeHTML(loan2.loanTypeDescription || "Станбен кредит")}</p>
            </div>
        </div>
    `;
}
