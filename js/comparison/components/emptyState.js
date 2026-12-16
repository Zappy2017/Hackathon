"use strict";

import { escapeHTML } from "../../core/helpers.js";

export function renderEmptyState(containers, title, message, icon) {
    containers.products.innerHTML = `
        <div class="comparison-empty">
            <i class="${icon}"></i>
            <h2>${escapeHTML(title)}</h2>
            <p>${escapeHTML(message)}</p>

            <a href="index.html" class="back-link">
                <i class="fa-solid fa-arrow-left"></i>
                Назад кон пребарување
            </a>
        </div>
    `;

    containers.summary.innerHTML = "";
    containers.sections.innerHTML = "";
    containers.additional.innerHTML = "";
    containers.disclaimer.innerHTML = "";
    containers.footer.innerHTML = "";
}
