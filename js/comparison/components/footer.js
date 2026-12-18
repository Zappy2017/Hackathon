import { t } from "../../core/i18n.js";
import { formatDate } from "../../core/formatting.js";
import { escapeHTML, getSafeURL } from "../../core/helpers.js";
import { depositLabels } from "../deposits.js";

export function renderFooter(container, first, second, isDeposit) {
    const dates = [first.timestamp, second.timestamp]
        .filter(Boolean)
        .map((value) => new Date(value))
        .filter((date) => !Number.isNaN(date.getTime()));

    const latestDate = dates.length
        ? new Date(Math.max(...dates.map((date) => date.getTime())))
        : null;

    const linksByUrl = new Map();
    [first, second].forEach((product) => {
        const url = getSafeURL(isDeposit ? product.urlDeposit : product.urlLoan);
        if (!url || linksByUrl.has(url)) return;

        const bank = product.bankDescription;
        const label = isDeposit ? depositLabels().details(bank) : t("compare.details", { bank });
        linksByUrl.set(
            url,
            `
            <a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">
                <i class="fa-solid fa-arrow-up-right-from-square"></i>
                ${escapeHTML(label)}
            </a>
        `
        );
    });

    const links = [...linksByUrl.values()];

    container.innerHTML = `
        <p>
            <i class="fa-regular fa-clock"></i>
            ${latestDate ? t("compare.lastUpdated", { date: formatDate(latestDate) }) : t("common.noData")}
        </p>
        ${links.join("")}
    `;
}
