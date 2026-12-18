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
    formatPercentage,
} from "../core/formatting.js";

const money = (amount, currency) => (amount == null ? "—" : formatAmount(amount, currency, 2));
const rate = (percent) => (percent == null ? "—" : `${formatNumber(percent, 0, 4)}%`);

export function costRateInfo(location) {
    const id = `cost-help-${location}`;
    return `<button type="button" class="cost-info" popovertarget="${id}" aria-describedby="${id}"
                data-i18n-aria-label="loan.costQuestion" aria-label="${esc(t("loan.costQuestion"))}">
                <span aria-hidden="true">i</span>
            </button>
            <span id="${id}" class="cost-explanation" popover data-i18n="loan.costExplanation">${esc(t("loan.costExplanation"))}</span>`;
}

function compareButton(id) {
    return `<button type="button" class="loan-compare" data-compare-loan="${esc(id)}">${t("nav.compare")}</button>`;
}

function conditionLabel(key, loan) {
    if (key === "rateChange")
        return t("condition.rateChange", {
            period: formatMonths(loan.conditions.fixedMonths),
            rate: rate(loan.conditions.nextRate),
        });
    return t(`condition.${key}`, { limit: rate(loan.conditions.incomeLimit) });
}

function totalKey(offer) {
    if (offer.nominalTotal !== null) return "finder.nominalTotal";
    return offer.partial ? "finder.partial" : "finder.total";
}

export function offerCard(offer, rank) {
    const { loan, initial, total, nominalTotal, review, flags } = offer;
    const warning =
        nominalTotal !== null && loan.conditions.ambiguous
            ? "alternatives"
            : (review[0] ?? flags[0]);
    const status = warning
        ? conditionLabel(warning, loan)
        : categoryLabel(loan.interesetRateTypeDescription);
    return `
        <li class="offer-card${rank === 1 ? " leading" : ""}">
            ${offerBank(rank, loan.bankDescription || t("common.bank"))}
            <div class="offer-payment">
                <strong>${money(initial, loan.currency)}</strong>
                <span>${initial === null ? t("finder.unknownPayment") : t("finder.startMonthly")}</span>
            </div>
            <div class="offer-numbers">
                <span>${t("finder.costRate")} <b>${rate(loan.totalCostRate)}</b>${costRateInfo(rank)}</span>
                <span>${t(totalKey(offer), { rate: rate(loan.nominalInterestRate) })}
                    <b>${money(total ?? nominalTotal, loan.currency)}</b></span>
            </div>
            ${
                status
                    ? `<p class="offer-hint">
                <i class="fa-solid ${warning ? "fa-circle-info" : "fa-lock"}" aria-hidden="true"></i>
                ${esc(status)}
            </p>`
                    : ""
            }
            ${rateSimulator()}
            <div class="offer-actions">
                <button type="button" class="loan-action" data-open-loan="${esc(loan.id)}" aria-haspopup="dialog">
                    ${t("finder.details")} <i class="fa-solid fa-angle-right" aria-hidden="true"></i>
                </button>
                ${compareButton(loan.id)}
            </div>
        </li>`;
}

function row(key, value, params) {
    const info = key === "loan.totalCost" ? costRateInfo("detail") : "";
    return `<div><dt>${t(key, params)}${info}</dt><dd>${esc(value || t("common.noData"))}</dd></div>`;
}

export function renderDetails(offer, input, rank, sort, hasScheduledTotals) {
    const {
        loan,
        initial,
        fixed,
        later,
        balance,
        totalFees,
        total,
        interest,
        share,
        review,
        flags,
    } = offer;
    const { conditions } = loan;
    const { fees, nextRate } = conditions;
    const cash = (amount) => money(amount, loan.currency);
    const url = getSafeURL(loan.urlLoan);
    const illustrated = offer.nominalTotal !== null;
    const nominal = rate(loan.nominalInterestRate);
    const sortLabel =
        sort === "total" && illustrated
            ? t("finder.nominalSort")
            : t(sort === "cost" ? "loan.totalCost" : `finder.${sort}`);
    const rankText =
        initial === null && (sort === "initial" || sort === "total")
            ? t("finder.rankUnavailable", { rank })
            : t("finder.rank", { rank, sort: sortLabel });
    const reasons = [...review, ...flags].map((key) => conditionLabel(key, loan));
    if (illustrated)
        reasons.unshift(
            t("finder.nominalNote", { rate: nominal, period: formatMonths(input.months) })
        );
    if (sort === "total" && hasScheduledTotals && (offer.partial || total === null)) {
        reasons.push(t("finder.totalOrder"));
    }
    const schedule = [];
    if (fixed > 0 && !conditions.ambiguous)
        schedule.push(row("finder.fixedFor", formatMonths(fixed)));
    if (balance !== null) schedule.push(row("finder.balance", cash(balance)));
    if (nextRate !== null && fixed < input.months && !conditions.irregular)
        schedule.push(row("finder.nextRate", rate(nextRate)));
    if (later !== null) schedule.push(row("finder.later", cash(later)));
    if (conditions.validUntil)
        schedule.push(row("finder.expiry", formatDate(conditions.validUntil)));

    document.getElementById("detail-title").textContent = loan.bankDescription || t("common.bank");
    document.getElementById("detail-body").innerHTML = `
        <p class="detail-product">${esc(categoryLabel(loan.loanTypeDescription))} · #${esc(loan.id)}<br> ${cash(input.amount)} · ${formatMonths(input.months)}</p>
        <p class="detail-reason">${rankText}</p>
        ${rateSimulator()}
        ${reasons.length ? `<ul class="detail-notes">${reasons.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
        <h3>${t("finder.conditions")}</h3>
        <dl>
            ${row("loan.totalCost", rate(loan.totalCostRate))}
            ${row("loan.nominalRate", nominal)}
            ${row("loan.rateType", categoryLabel(loan.interesetRateTypeDescription))}
            ${row("loan.maxAmount", cash(loan.maxAmount))}
            ${row("loan.maxTerm", formatMonths(loan.deadlineMonths))}
            ${row("finder.incomeBank", categoryLabel(loan.incomeTypeDescription))}
            ${row("loan.isSecured", formatBoolean(loan.isLoanSecured))}
            ${row("loan.fxClause", formatBoolean(loan.foreignExchangeClause))}
        </dl>
        <h3>${t("finder.original")}</h3>
        <p class="bank-terms" dir="auto">${esc(loan.additionalData.trim() || t("compare.noAdditional"))}</p>
        <h3>${t("calculator.estimate")}</h3>
        <dl>
            ${row("finder.initial", cash(initial))}
            ${schedule.join("")}
            ${share !== null ? row(illustrated ? "finder.firstShare" : "finder.share", formatPercentage(share)) : ""}
            ${fees.upfront ? row("finder.bankUpfront", cash(fees.upfront)) : ""}
            ${fees.monthly ? row("finder.bankMonthly", cash(fees.monthly)) : ""}
            ${input.upfront || input.monthly ? row("finder.extraTotal", cash(input.upfront + input.monthly * input.months)) : ""}
            ${row("finder.knownFees", cash(totalFees))}
            ${row(illustrated ? "finder.interestAtRate" : "calculator.interest", cash(interest), { rate: nominal })}
            ${row(totalKey(offer), cash(total ?? offer.nominalTotal), { rate: nominal })}
        </dl>
        <p class="detail-footnote">${t("finder.assumptions")}</p>
        <p class="detail-footnote">${t("compare.lastUpdated", { date: formatDate(loan.timestamp) })}</p>
        ${
            url
                ? `<a class="loan-action" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
            ${t("calculator.more")} <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
        </a>`
                : ""
        }
    `;
}
