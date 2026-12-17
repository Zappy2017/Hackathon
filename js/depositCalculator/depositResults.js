import { categoryLabel, t } from "../core/i18n.js";
import { escapeHTML as esc, getSafeURL } from "../core/helpers.js";
import { formatAmount, formatBoolean, formatDate, formatMonths, formatNumber } from "../core/formatting.js";

const percent = (value) => `${formatNumber(value, 0, 4)}%`;
const bankName = (d) => d.bank || t("common.bank");
const rateType = (d) => categoryLabel(d.rateType) || t("common.noData");
const note = (key) => t(`deposit.note.${key}`);

export function depositCard(offer, rank) {
    const { deposit: d, net, rate, total, flags } = offer;
    const status = flags.length ? note(flags[0]) : rateType(d);
    return `
        <li class="offer-card${rank === 1 ? " leading" : ""}">
            <div class="offer-bank">
                <span class="offer-rank">${rank}</span>
                <h3>${esc(bankName(d))}</h3>
            </div>
            <div class="offer-payment">
                <strong>${formatAmount(net, d.currency, 2)}</strong>
                <span>${t("deposit.net")}</span>
            </div>
            <div class="offer-numbers">
                <span>${t("deposit.rate")} <b>${percent(rate)}</b></span>
                <span>${t("deposit.total")} <b>${formatAmount(total, d.currency, 2)}</b></span>
            </div>
            <p class="offer-hint">
                <i class="fa-solid ${flags.length ? "fa-circle-info" : "fa-lock"}" aria-hidden="true"></i>
                ${esc(status)}
            </p>
            <div class="offer-actions">
                <button type="button" class="loan-action" data-open-deposit="${esc(d.id)}" aria-haspopup="dialog">
                    ${t("finder.details")} <i class="fa-solid fa-angle-right" aria-hidden="true"></i>
                </button>
                <button type="button" class="loan-compare" data-compare-deposit="${esc(d.id)}">${t("nav.compare")}</button>
            </div>
        </li>`;
}

function bankTerms(d) {
    const url = getSafeURL(d.url);
    return `
        <p class="bank-terms" dir="auto">${esc(d.original || t("compare.noAdditional"))}</p>
        ${d.updated ? `<p class="detail-footnote">${t("compare.lastUpdated", { date: formatDate(d.updated) })}</p>` : ""}
        ${url ? `<a class="loan-action" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
            ${t("calculator.more")} <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
        </a>` : ""}`;
}

function rows(offer, tax) {
    const { deposit: d, rate, gross, withheld, net, total } = offer;
    const cash = (value) => formatAmount(value, d.currency, 2);
    const conditions = d.conditions;
    const availability = (value) => value === null ? t("deposit.confirm") : formatBoolean(value);
    return [
        ["deposit.earnings", cash(net)],
        ["deposit.total", cash(total)],
        ["deposit.rate", percent(rate)],
        ["loan.rateType", rateType(d)],
        ["deposit.minimum", cash(d.minimum)],
        ["deposit.gross", cash(gross)],
        ["deposit.tax", `${cash(withheld)} (${percent(tax)})`],
        ["deposit.early", availability(conditions.early)],
        ["deposit.topUp", availability(conditions.topUp)],
        ["finder.expiry", conditions.expires ? formatDate(conditions.expires) : "—"],
    ];
}

function details(offer, input, rank, sort) {
    const { deposit: d, flags } = offer;
    const notes = flags.map(note);
    if (sort === "earnings" && offer.conditional) notes.push(t("deposit.order"));
    const fields = rows(offer, input.tax);
    if (offer.rate !== d.rate) fields.push(["deposit.listed", percent(d.rate)]);
    return `
        <p class="detail-reason">${t("finder.rank", { rank, sort: t(`deposit.${sort}`) })} · #${esc(d.id)}</p>
        ${notes.length ? `<ul class="detail-notes">${notes.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
        <h3>${t("calculator.estimate")}</h3>
        <dl>${fields.filter(([, value]) => value !== "—").map(([key, value]) =>
            `<div><dt>${t(key)}</dt><dd>${esc(value)}</dd></div>`).join("")}
        </dl>
        <h3>${t("finder.original")}</h3>
        ${bankTerms(d)}`;
}

function comparison(offers, input) {
    const [left, right] = offers.map((offer) => rows(offer, input.tax));
    const best = (value, other) => value > other ? ' class="higher"' : "";
    return `
        <table class="deposit-pair">
            <thead><tr>${offers.map(({ deposit: d }) =>
                `<th scope="col">${esc(bankName(d))}<br>#${esc(d.id)}</th>`).join("")}</tr></thead>
            ${left.map(([key, a], i) => {
                const b = right[i][1];
                if (a === "—" && b === "—") return "";
                const earnings = key === "deposit.earnings";
                return `<tbody>
                    <tr><th colspan="2" scope="rowgroup">${t(key)}</th></tr>
                    <tr><td${earnings ? best(offers[0].net, offers[1].net) : ""}>${esc(a)}</td>
                        <td${earnings ? best(offers[1].net, offers[0].net) : ""}>${esc(b)}</td></tr>
                </tbody>`;
            }).join("")}
        </table>
        ${offers.map(({ deposit: d, flags }) => `<details>
            <summary>${esc(bankName(d))} · #${esc(d.id)}</summary>
            ${flags.length ? `<p class="detail-reason">${flags.map(note).map(esc).join(" ")}</p>` : ""}
            ${bankTerms(d)}
        </details>`).join("")}`;
}

export function renderDepositDetails(offers, input, rank, sort) {
    const pair = offers.length === 2;
    document.getElementById("detail-title").textContent = pair ? t("deposit.compare") : bankName(offers[0].deposit);
    document.getElementById("detail-body").innerHTML = `
        <p class="detail-product">${formatAmount(input.amount, input.currency, 2)} · ${formatMonths(input.months)}</p>
        ${pair ? comparison(offers, input) : details(offers[0], input, rank, sort)}
        <p class="detail-footnote">${t("deposit.assumptions")}</p>`;
}
