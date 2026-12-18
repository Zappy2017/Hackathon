import { categoryLabel, t } from "../core/i18n.js";
import { offerBank } from "../core/bankLogo.js";
import { rateSimulator } from "../core/rateSimulator.js";
import { escapeHTML as esc, getSafeURL } from "../core/helpers.js";
import {
    formatAmount,
    formatBoolean,
    formatDate,
    formatMonths,
    formatNumber,
} from "../core/formatting.js";

const percent = (value) => `${formatNumber(value, 0, 4)}%`;
const bankName = (d) => d.bank || t("common.bank");
const rateType = (d) => categoryLabel(d.rateType) || t("common.noData");
const note = (key) => t(`deposit.note.${key}`);

export function depositCard(offer, rank) {
    const { deposit: d, net, rate, total, flags } = offer;
    const status = flags.length ? note(flags[0]) : rateType(d);
    return `
        <li class="offer-card${rank === 1 ? " leading" : ""}">
            ${offerBank(rank, bankName(d))}
            <div class="offer-payment">
                <strong>${formatAmount(net, d.currency, 2)}</strong>
                <span>${t("deposit.net")}</span>
            </div>
            <div class="offer-numbers">
                <span>${t("deposit.rate")} <b>${percent(rate)}${offer.hasStep ? " → " + percent(d.schedule.nextRate) : ""}</b></span>
                <span>${t("deposit.total")} <b>${formatAmount(total, d.currency, 2)}</b></span>
            </div>
            <p class="offer-hint">
                <i class="fa-solid ${flags.length ? "fa-circle-info" : "fa-lock"}" aria-hidden="true"></i>
                ${esc(status)}
            </p>
            ${rateSimulator()}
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
        ${
            url
                ? `<a class="loan-action" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
            ${t("calculator.more")} <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
        </a>`
                : ""
        }`;
}

function rows(offer, tax) {
    const { deposit: d, rate, gross, withheld, net, total } = offer;
    const cash = (value) => formatAmount(value, d.currency, 2);
    const conditions = d.conditions;
    const availability = (value) => (value === null ? t("deposit.confirm") : formatBoolean(value));
    return [
        ["deposit.earnings", cash(net)],
        ["deposit.total", cash(total)],
        ["deposit.rate", percent(rate)],
        ...(offer.hasStep
            ? [
                  ["finder.fixedFor", formatMonths(d.schedule.fixedMonths)],
                  ["finder.nextRate", percent(d.schedule.nextRate)],
              ]
            : []),
        ["loan.rateType", rateType(d)],
        ["deposit.minimum", cash(d.minimum)],
        ["deposit.gross", cash(gross)],
        ["deposit.tax", `${cash(withheld)} (${percent(tax)})`],
        ["deposit.early", availability(conditions.early)],
        ["deposit.topUp", availability(conditions.topUp)],
        ["finder.expiry", conditions.expires ? formatDate(conditions.expires) : "—"],
    ];
}

export function renderDepositDetails(offer, input, rank, sort) {
    const { deposit: d, flags } = offer;
    const notes = flags.map(note);
    if (sort === "earnings" && offer.conditional) notes.push(t("deposit.order"));
    const fields = rows(offer, input.tax);
    if (offer.rate !== d.rate) fields.push(["deposit.listed", percent(d.rate)]);
    document.getElementById("detail-title").textContent = bankName(d);
    document.getElementById("detail-body").innerHTML = `
        <p class="detail-product">${formatAmount(input.amount, input.currency, 2)} · ${formatMonths(input.months)}</p>
        <p class="detail-reason">${t("finder.rank", { rank, sort: t(`deposit.${sort}`) })} · #${esc(d.id)}</p>
        ${rateSimulator()}
        ${notes.length ? `<ul class="detail-notes">${notes.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
        <h3>${t("calculator.estimate")}</h3>
        <dl>${fields
            .filter(([, value]) => value !== "—")
            .map(([key, value]) => `<div><dt>${t(key)}</dt><dd>${esc(value)}</dd></div>`)
            .join("")}
        </dl>
        <h3>${t("finder.original")}</h3>
        ${bankTerms(d)}
        <p class="detail-footnote">${t("deposit.assumptions")}</p>`;
}
