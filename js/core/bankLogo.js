import { getBanks, getBankById } from "../api.js";
import { escapeHTML } from "./helpers.js";

// bank/{id} returns { isSuccess, data: { logo, logoBase64, ... } } where the
// logo fields are bare base64 strings (no data: prefix).
function mimeFromBase64(b64) {
    if (b64.startsWith("iVBOR")) return "image/png";
    if (b64.startsWith("/9j/")) return "image/jpeg";
    if (b64.startsWith("R0lGOD")) return "image/gif";
    if (b64.startsWith("UklGR")) return "image/webp";
    if (b64.startsWith("PHN2Zy") || b64.startsWith("PD94bW")) return "image/svg+xml";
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

// Offers identify banks by name. Share lookups across repeated offers,
// calculator updates and the comparison bar.
let directory;
const logos = new Map();
const normalize = (name) =>
    String(name ?? "")
        .normalize("NFKC")
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();

async function loadDirectory() {
    const response = await getBanks();
    const banks = response?.data ?? response;
    if (!Array.isArray(banks)) throw new Error("Invalid bank directory");
    const byName = new Map();
    for (const bank of banks) {
        byName.set(normalize(bank.description), bank);
        if (bank.shortName) byName.set(normalize(bank.shortName), bank);
    }
    return byName;
}

export async function getBankBranding(description) {
    const name = normalize(description);
    if (!name) return null;
    directory ??= loadDirectory().catch(() => {
        directory = null;
        return new Map();
    });
    const bank = (await directory).get(name);
    if (!bank) return null;

    const id = bank.bankId;
    let logo = pickLogoSrc(bank);
    if (!logo && id != null) {
        if (!logos.has(id)) {
            logos.set(
                id,
                getBankById(id)
                    .then(pickLogoSrc)
                    .catch(() => {
                        logos.delete(id);
                        return "";
                    })
            );
        }
        logo = await logos.get(id);
    }
    return { bankName: bank.shortName || bank.description, logo };
}

export function offerBank(rank, name) {
    const initials = String(name).trim().slice(0, 2).toUpperCase();
    return `
        <div class="offer-bank">
            <span class="offer-rank">${rank}</span>
            <span class="offer-logo" aria-hidden="true" data-bank-logo="${escapeHTML(name)}">${escapeHTML(initials)}</span>
            <h3>${escapeHTML(name)}</h3>
        </div>`;
}

export function showOfferLogos(list) {
    list.querySelectorAll("[data-bank-logo]").forEach(async (badge) => {
        const bank = await getBankBranding(badge.dataset.bankLogo);
        if (!bank?.logo || !badge.isConnected) return;
        const image = new Image();
        image.alt = "";
        // Keep the initials in place until the image loads successfully.
        image.onload = () => badge.replaceChildren(image);
        image.src = bank.logo;
    });
}

// Use the most vivid color in a small logo sample for decorative lines only.
// External logos keep the default theme accent and never enter the canvas.
function tintCard(card, image) {
    if (!image.src.startsWith("data:image/")) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 20;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, 20, 20);
    const pixels = ctx.getImageData(0, 0, 20, 20).data;
    let best = 35;
    let tint;
    for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        const score = chroma * (pixels[i + 3] / 255);
        if (score > best) {
            best = score;
            tint = `rgb(${r} ${g} ${b})`;
        }
    }
    if (tint) card.style.setProperty("--bank-ink", tint);
}

export async function showBankLogo(card, bank) {
    try {
        const src = pickLogoSrc(bank);
        if (!src) return;
        const image = new Image();
        image.className = "bank-card__logo";
        image.alt = "";
        image.src = src;
        await image.decode();
        card.querySelector(".bank-card__badge").replaceChildren(image);
        tintCard(card, image);
    } catch (error) {
        // The card stays usable with the bank's initials.
        console.warn("Could not display the bank logo", error);
    }
}
