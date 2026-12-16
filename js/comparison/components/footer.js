"use strict";

import { formatDate } from "../../core/formatting.js";
import { escapeHTML, getSafeURL } from "../../core/helpers.js";

export function renderFooter(container, loan1, loan2) {
    const dates = [loan1.timestamp, loan2.timestamp]
        .filter(Boolean)
        .map((value) => new Date(value))
        .filter((date) => !Number.isNaN(date.getTime()));

    const latestDate = dates.length
        ? new Date(Math.max(...dates.map((date) => date.getTime())))
        : null;

    const url1 = getSafeURL(loan1.urlLoan);
    const url2 = getSafeURL(loan2.urlLoan);

    container.innerHTML = `
        <p>
            <i class="fa-regular fa-clock"></i>
            Последно ажурирање на податоците:
            ${latestDate ? formatDate(latestDate) : "Нема податок"}
        </p>

        ${
            url1
                ? `
            <a href="${escapeHTML(url1)}" target="_blank" rel="noopener noreferrer">
                <i class="fa-solid fa-arrow-up-right-from-square"></i>
                Повеќе информации за кредитот од ${escapeHTML(loan1.bankDescription)}
            </a>
        `
                : ""
        }

        ${
            url2
                ? `
            <a href="${escapeHTML(url2)}" target="_blank" rel="noopener noreferrer">
                <i class="fa-solid fa-arrow-up-right-from-square"></i>
                Повеќе информации за кредитот од ${escapeHTML(loan2.bankDescription)}
            </a>
        `
                : ""
        }
    `;
}
