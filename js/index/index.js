import { getBanks, getBankById } from "../api.js";
import { escapeHTML, getSafeURL } from "../core/helpers.js";
import { t } from "../core/i18n.js";
import { showBankLogo } from "../core/bankLogo.js";

const container = document.getElementById("banks-container");
const search = document.getElementById("bank-search");
const count = document.getElementById("bank-count");
const status = document.getElementById("bank-status");

async function loadLogo(card) {
    try {
        await showBankLogo(card, await getBankById(card.dataset.bankId));
    } catch (error) {
        console.warn("Bank logo unavailable", error);
    }
}

function bankCard(bank) {
    const id = String(bank.bankId);
    const name = bank.description || bank.shortName;
    const initials = (bank.shortName || name).slice(0, 2).toUpperCase();
    const url = getSafeURL(bank.baseUrl);
    const domain = url ? new URL(url).hostname.replace(/^www\./, "") : "";
    const keywords = [name, bank.shortName, bank.bic, domain].join(" ").toLowerCase();

    return `
        <a class="bank-card" href="inspect.html?id=${encodeURIComponent(id)}"
           data-bank-id="${escapeHTML(id)}" data-search="${escapeHTML(keywords)}">
            <span class="bank-card__badge" aria-hidden="true">${escapeHTML(initials)}</span>
            <span class="bank-card__identity">
                <span class="bank-card__name">${escapeHTML(name)}</span>
                ${domain ? `<span class="bank-card__domain">${escapeHTML(domain)}</span>` : ""}
            </span>
            <svg class="bank-card__arrow" aria-hidden="true" viewBox="0 0 24 24">
                <path d="M5 12h14m-6-6 6 6-6 6" />
            </svg>
        </a>`;
}

function filterBanks() {
    const query = search.value.trim().toLowerCase();
    let matches = 0;
    for (const card of container.children) {
        card.hidden = !card.dataset.search.includes(query);
        if (!card.hidden) matches++;
    }
    count.value = String(matches);
    status.hidden = matches > 0;
}

// getBanks() may return an array, a wrapped object ({ data: [...] }),
// a JSON string, or a raw fetch Response. Turn any of those into an array.
async function normalizeBanks(result) {
    let data = result;

    if (typeof Response !== "undefined" && data instanceof Response) {
        data = await data.json();
    }
    if (typeof data === "string") {
        data = JSON.parse(data);
    }
    if (Array.isArray(data)) return data;

    const wrapped =
        data?.data ??
        data?.banks ??
        data?.items ??
        data?.result ??
        data?.results ??
        data?.value;
    if (Array.isArray(wrapped)) return wrapped;

    console.error("Unexpected getBanks() response shape:", result);
    throw new Error("getBanks() did not return a list of banks");
}

async function init() {
    try {
        const banks = (await normalizeBanks(await getBanks())).filter(
            (bank) => bank.isActive && bank.bankId != null && (bank.description || bank.shortName),
        );
        container.innerHTML = banks.map(bankCard).join("");
        status.dataset.i18n = "bank.noMatches";
        status.textContent = t("bank.noMatches");
        count.hidden = false;
        filterBanks();
        search.addEventListener("input", filterBanks);
        for (const card of container.children) loadLogo(card);
    } catch (error) {
        console.error(error);
        status.dataset.i18n = "bank.error";
        status.textContent = t("bank.error");
        status.setAttribute("role", "alert");
    } finally {
        container.setAttribute("aria-busy", "false");
    }
}

init();
