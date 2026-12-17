import { getBanks, getBankById } from "../api.js";
import { onLanguageChange, t } from "../core/i18n.js";

const container = document.getElementById("banks-container");
const actions = document.querySelector(".container");

const logoCache = new Map(); // bankId -> logo src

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

// ---------- Logos (loaded asynchronously after the page renders) ----------

// bank/{id} returns { isSuccess, data: { logo, logoBase64, ... } } where the
// logo fields are bare base64 strings (no data: prefix).
function mimeFromBase64(b64) {
    if (b64.startsWith("iVBOR")) return "image/png";
    if (b64.startsWith("/9j/")) return "image/jpeg";
    if (b64.startsWith("R0lGOD")) return "image/gif";
    if (b64.startsWith("UklGR")) return "image/webp";
    if (b64.startsWith("PHN2Zy") || b64.startsWith("PD94bW"))
        return "image/svg+xml";
    return "image/png";
}

function pickLogoSrc(detail) {
    const payload = detail?.data ?? detail;
    const raw = payload?.logoBase64 || payload?.logo;
    if (typeof raw !== "string" || !raw) return "";

    if (/^data:image\//.test(raw)) return raw;
    if (/^https?:\/\//.test(raw)) return raw;

    const b64 = raw.replace(/\s/g, "");
    return `data:${mimeFromBase64(b64)};base64,${b64}`;
}

function setLogo(bankId, src) {
    const badge = container.querySelector(
        `.bank-card__badge[data-bank-id="${CSS.escape(String(bankId))}"]`,
    );
    if (!badge) return;

    const img = new Image();
    img.className = "bank-card__logo";
    img.alt = "";
    // Only swap out the initials once the image has actually loaded
    img.onload = () => badge.replaceChildren(img);
    img.src = src;
}

// Fire-and-forget: each logo appears as soon as its own request finishes.
function loadLogos(banks) {
    banks.forEach(async (bank) => {
        try {
            const src = pickLogoSrc(await getBankById(bank.bankId));
            if (!src) return;
            logoCache.set(bank.bankId, src);
            setLogo(bank.bankId, src);
        } catch (err) {
            console.warn(`Logo for bank ${bank.bankId} failed`, err);
        }
    });
}

// ---------- Rendering ----------

function bankCard(bank) {
    const website = safeUrl(bank.baseUrl);
    const name = escapeHtml(bank.description);
    return `
        <article class="bank-card" data-search="${escapeHtml(
            `${bank.description} ${bank.shortName} ${bank.bic}`.toLowerCase(),
        )}">
            <header class="bank-card__head">
                <div class="bank-card__badge" data-bank-id="${escapeHtml(bank.bankId)}" aria-hidden="true">
                    ${escapeHtml((bank.shortName || "?").slice(0, 2))}
                </div>
                <div class="bank-card__titles">
                    <h3 class="bank-card__name">
                        <a href="inspect.html?id=${bank.bankId}">${name}</a>
                    </h3>
                    <p class="bank-card__short">${escapeHtml(bank.shortName)}</p>
                </div>
            </header>

            <dl class="bank-card__meta">
                <div>
                    <dt>BIC</dt>
                    <dd>${hasBic(bank.bic) ? escapeHtml(bank.bic) : t("common.noData")}</dd>
                </div>
                <div>
                    <dt>${t("bank.id")}</dt>
                    <dd>${escapeHtml(bank.bankId)}</dd>
                </div>
            </dl>

            <footer class="bank-card__actions">
                ${linkButton(bank.depositUrl, "fa-piggy-bank", t("bank.depositRates"))}
                ${linkButton(bank.loanUrl, "fa-hand-holding-dollar", t("bank.loanRates"), "bank-link--loan")}
                ${
                    website
                        ? `<a class="bank-card__site" href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(t("bank.openWebsite", { bank: bank.shortName }))}">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i>
                        </a>`
                        : ""
                }
            </footer>
        </article>`;
}

function renderBanks(banks) {
    if (!banks.length) {
        container.innerHTML = `<p class="banks-empty">${t("bank.noMatches")}</p>`;
        return;
    }
    container.innerHTML = `<div class="banks-grid">${banks.map(bankCard).join("")}</div>`;
    // Searching re-renders the cards, so re-apply logos that already loaded
    logoCache.forEach((src, id) => setLogo(id, src));
}

function renderSearch(onInput) {
    const wrap = document.createElement("div");
    wrap.className = "banks-toolbar";
    wrap.innerHTML = `
        <h1 class="banks-title" data-i18n="nav.banks">${t("nav.banks")}</h1>
        <label class="banks-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="search" data-i18n-placeholder="bank.filter" placeholder="${t("bank.filter")}"
                   data-i18n-aria-label="nav.search" aria-label="${t("nav.search")}" />
        </label>`;
    const input = wrap.querySelector("input");
    const refresh = () => onInput(input.value.trim().toLowerCase());
    input.addEventListener("input", refresh);
    onLanguageChange(refresh);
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
    container.innerHTML = `<p class="banks-empty" role="status" data-i18n="bank.loading">${t("bank.loading")}</p>`;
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
        loadLogos(all); // not awaited, so the page is interactive immediately
    } catch (err) {
        console.error(err);
        container.innerHTML = `<p class="banks-empty" role="alert" data-i18n="bank.error">${t("bank.error")}</p>`;
    }
}

init();
