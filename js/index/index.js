import { getBanks } from "../api.js";

const container = document.getElementById("banks-container");
const actions = document.querySelector(".container");

const escapeHtml = (value = "") =>
    String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");

const hasBic = (bic) => /^[A-Z0-9]{8,11}$/.test(bic || "");

// Only allow http(s) links
const safeUrl = (url) => {
    try {
        const parsed = new URL(url);
        return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
    } catch {
        return "";
    }
};

function linkButton(url, icon, label, variant = "") {
    const href = safeUrl(url);
    if (!href) {
        return `<span class="bank-link ${variant} is-disabled" aria-disabled="true">
            <i class="fa-solid ${icon}"></i> ${label}
        </span>`;
    }
    return `<a class="bank-link ${variant}" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
        <i class="fa-solid ${icon}"></i> ${label}
    </a>`;
}

function bankCard(bank) {
    const website = safeUrl(bank.baseUrl);
    return `
        <article class="bank-card" data-search="${escapeHtml(
            `${bank.description} ${bank.shortName} ${bank.bic}`.toLowerCase(),
        )}">
            <header class="bank-card__head">
                <div class="bank-card__badge" aria-hidden="true">
                    ${escapeHtml((bank.shortName || "?").slice(0, 2))}
                </div>
                <div class="bank-card__titles">
                    <h3 class="bank-card__name"><a href="${"#"}">${escapeHtml(bank.description)}</a></h3>
                    <p class="bank-card__short">${escapeHtml(bank.shortName)}</p>
                </div>
            </header>

            <dl class="bank-card__meta">
                <div>
                    <dt>BIC</dt>
                    <dd>${hasBic(bank.bic) ? escapeHtml(bank.bic) : "Not available"}</dd>
                </div>
                <div>
                    <dt>Bank ID</dt>
                    <dd>${escapeHtml(bank.bankId)}</dd>
                </div>
            </dl>

            <footer class="bank-card__actions">
                ${linkButton(bank.depositUrl, "fa-piggy-bank", "Deposit rates")}
                ${linkButton(bank.loanUrl, "fa-hand-holding-dollar", "Loan rates", "bank-link--loan")}
                ${
                    website
                        ? `<a class="bank-card__site" href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${escapeHtml(bank.shortName)} website">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i>
                        </a>`
                        : ""
                }
            </footer>
        </article>`;
}

function renderBanks(banks) {
    if (!banks.length) {
        container.innerHTML = `<p class="banks-empty">No banks match your search. Try a different name or BIC.</p>`;
        return;
    }
    container.innerHTML = `<div class="banks-grid">${banks.map(bankCard).join("")}</div>`;
}

function renderSearch(onInput) {
    const wrap = document.createElement("div");
    wrap.className = "banks-toolbar";
    wrap.innerHTML = `
        <h1 class="banks-title">Banks</h1>
        <label class="banks-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="search" placeholder="Search by name or BIC" aria-label="Search banks" />
        </label>`;
    wrap.querySelector("input").addEventListener("input", (e) =>
        onInput(e.target.value.trim().toLowerCase()),
    );
    actions.prepend(wrap);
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
    container.innerHTML = `<p class="banks-empty" role="status">Loading banks…</p>`;
    try {
        const all = (await normalizeBanks(await getBanks())).filter(
            (b) => b.isActive,
        );

        renderSearch((query) => {
            const filtered = all.filter((b) =>
                `${b.description} ${b.shortName} ${b.bic}`
                    .toLowerCase()
                    .includes(query),
            );
            renderBanks(filtered);
        });
        renderBanks(all);
    } catch (err) {
        console.error(err);
        container.innerHTML = `<p class="banks-empty" role="alert">Couldn't load banks. Check your connection and reload the page.</p>`;
    }
}

init();
