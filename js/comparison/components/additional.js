import { t } from "../../core/i18n.js";

import { escapeHTML } from "../../core/helpers.js";

export function renderAdditionalInformation(container, loan1, loan2) {
    container.innerHTML = `
        <section class="comparison-section">
            <div class="section-heading">
                <span class="section-icon">
                    <i class="fa-solid fa-circle-info"></i>
                </span>

                <h2>${t("compare.additional")}</h2>
            </div>

            <div class="comparison-products">
                <div class="product-info">
                    <h3>${escapeHTML(loan1.bankDescription)}</h3>

                    <p>${escapeHTML(loan1.additionalData || t("compare.noAdditional"))}</p>
                </div>

                <div class="product-info">
                    <h3>${escapeHTML(loan2.bankDescription)}</h3>

                    <p>${escapeHTML(loan2.additionalData || t("compare.noAdditional"))}</p>
                </div>
            </div>
        </section>
    `;
}
