const currencies = { МКД: "MKD", ЕУР: "EUR", УСД: "USD" };

export function currencyCode(description) {
    const code = String(description ?? "")
        .trim()
        .toUpperCase();
    return currencies[code] ?? code;
}

function dateFrom(match) {
    if (!match) return null;
    const [, day, month, year] = match.map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
        ? date
        : null;
}

// Read only explicit amount bands in the selected currency. Other percentages
// may describe a different product, payment frequency, or a monthly rate step.
function amountBands(text, currency) {
    const bands = [];
    const ranges =
        /(?:^|[\s(/])(\d+(?:\.\d{3})*)\s*до\s*(\d+(?:\.\d{3})*)\s*(мкд|еур|усд|mkd|eur|usd)\s*[-–:]\s*(\d+(?:[,.]\d+)?)\s*(?=%|\/|\)|;|$)/gu;
    const above =
        /над\s+(\d+(?:\.\d{3})*)\s*(мкд|еур|усд|mkd|eur|usd)\s*[-–:]\s*(\d+(?:[,.]\d+)?)\s*(?=%|\/|\)|;|$)/gu;
    const amount = (s) => Number(s.replaceAll(".", ""));
    const percent = (s) => Number(s.replace(",", "."));
    for (const [, min, max, code, rate] of text.matchAll(ranges)) {
        if (currencyCode(code) === currency && amount(min) <= amount(max)) {
            bands.push({ min: amount(min), max: amount(max), rate: percent(rate) });
        }
    }
    for (const [, min, code, rate] of text.matchAll(above)) {
        if (currencyCode(code) === currency)
            bands.push({ above: amount(min), rate: percent(rate) });
    }
    return bands;
}

export function depositConditions(description, currency) {
    const text = description.toLowerCase().replace(/\s+/g, " ").trim();
    const starts = dateFrom(
        text.match(/(?:важност|важи|промотивен период) од (\d\d?)\.(\d\d?)\.(\d{4})/)
    );
    const expires = dateFrom(
        text.match(/(?:важност|важи|промотивен период|промоција) до (\d\d?)\.(\d\d?)\.(\d{4})/)
    );
    const bands = amountBands(text, currency);
    const flags = [];
    if (/детско|детски|малолетни|до 18 години|children|minors/.test(text)) flags.push("children");
    if (/(?:^|[ /])(?:плата|пензија)|salary|pension/.test(text)) flags.push("income");
    if (/членски депозит|лично банкарство$|members only/.test(text)) flags.push("member");
    if (/инвестициски|инвестициска|инвестира во|investment fund/.test(text))
        flags.push("investment");
    if (/дебитни картички|debit card/.test(text)) flags.push("card");
    if (/студентски/.test(text)) flags.push("eligibility");
    if (/фиксен додаток|bonus rate/.test(text)) flags.push("bonus");
    const restricted = flags.length > 0;

    if (
        /само преку дигитални|единствено преку|преку мклик|преку мобилно банкарство|online only/.test(
            text
        )
    )
        flags.push("online");
    if (/промо|promo/.test(text)) flags.push("promo");
    const stepped = /скалеста|прогресивна|растечка|постепено|степенеста|step.up/.test(text);
    if (stepped) flags.push("stepped");
    if (/без исплата на камата|губи.*камата|forfeit.*interest/.test(text))
        flags.push("loseInterest");
    if (/антиципативна|исплата на камата на денот на орочување/.test(text)) flags.push("advance");
    else if (
        /месечна исплата|месечна или рочна|камата месечно|месечна основа|месечно ниво|monthly payout/.test(
            text
        )
    )
        flags.push("monthly");
    if (/автоматско реорочување/.test(text) && !/без автоматско|нема автоматско/.test(text))
        flags.push("renewal");
    if (/златен плус|стимулативни каматни|премиум плус/.test(text)) flags.push("otherRates");

    // No mention of a feature is different from an explicit exclusion.
    let early =
        /предвремено разорочување|предвремено раскинување|предвремено повлекување|early withdrawal/.test(
            text
        ) || null;
    if (/(?:нема|без|не е дозволено) (?:можност за )?предвремено|no early withdrawal/.test(text))
        early = false;
    let topUp = /дополнител(?:ни|на|а) уплат|top.up/.test(text) || null;
    if (
        /(?:без|нема) (?:можност за )?дополнител|дополнител(?:ни|на) уплат[аи] нема|no top.up/.test(
            text
        )
    )
        topUp = false;

    return { starts, expires, bands, flags, restricted, stepped, early, topUp };
}
