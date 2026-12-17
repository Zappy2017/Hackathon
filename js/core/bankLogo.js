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
