import { categoryLabel, t } from "../core/i18n.js";
import { escapeHTML as esc, getSafeURL } from "../core/helpers.js";
import {
    formatAmount,
    formatBoolean,
    formatCurrency,
    formatDate,
    formatMonths,
    formatNumber,
} from "../core/formatting.js";

const present = (value) => value != null && value !== "";
const productId = (row, loans) => (loans ? row.loanId : (row.depozitId ?? row.depositId));
const percent = (value) => (present(value) ? `${formatNumber(value, 0, 4)}%` : "—");
const money = (row) =>
    present(row.maxAmount) ? formatAmount(row.maxAmount, row.currencyDescription) : "—";
const rateType = (row) => row.interesetRateTypeDescription ?? row.interestRateTypeDescription;
const sight = (row) => row.isSightDeposit === true || row.isSightDeposit === "true";
const termValue = (row) => (sight(row) ? "sight" : row.deadlineMonths);
const termLabel = (value) => (value === "sight" ? t("bank.sightDeposit") : formatMonths(value));

function loanName(type) {
    const name = categoryLabel(type);
    for (const key of ["consumer", "specific", "pensioners"]) {
        if (name === t(`category.${key}`)) return t(`finder.${key}`);
    }
    return name || t("common.loan");
}

export function filterFields(loans) {
    return [
        loans
            ? { label: "loan.type", value: (row) => row.loanTypeDescription, format: loanName }
            : { label: "common.term", value: termValue, format: termLabel },
        {
            label: "common.currency",
            value: (row) => row.currencyDescription,
            format: formatCurrency,
        },
        { label: "loan.rateType", value: rateType, format: categoryLabel },
        ...(loans
            ? [
                  {
                      label: "finder.incomeBank",
                      value: (row) => row.incomeTypeDescription,
                      format: categoryLabel,
                  },
              ]
            : []),
    ];
}

function productTitle(row, loans) {
    if (loans) return loanName(row.loanTypeDescription);
    return t(sight(row) ? "bank.sightDeposit" : "bank.termDeposit");
}

function metric(key, value) {
    return `<div><dt>${t(key)}</dt><dd>${esc(value)}</dd></div>`;
}

export function productCard(row, loans, index) {
    const id = productId(row, loans);
    const title = productTitle(row, loans);
    const type = categoryLabel(rateType(row));
    const showCost = loans && present(row.totalCostRate);
    const rate = showCost ? row.totalCostRate : row.nominalInterestRate;
    const term =
        !sight(row) && present(row.deadlineMonths)
            ? t("common.monthsShort", { count: formatNumber(row.deadlineMonths) })
            : null;
    return `
        <li class="product-card">
            <div class="product-heading">
                <h2>${esc(title)}</h2>
                ${type ? `<span class="rate-type">${esc(type)}</span>` : ""}
            </div>
            <dl class="product-metrics">
                ${metric(showCost ? "loan.totalCostShort" : "deposit.rate", percent(rate))}
                ${metric(loans ? "bank.maximum" : "bank.minimum", money(row))}
                ${term ? metric(loans ? "bank.maxTerm" : "common.term", term) : ""}
            </dl>
            <div class="product-actions">
                <button type="button" data-product="${index}" aria-haspopup="dialog">
                    ${t("finder.details")} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
                </button>
                ${
                    present(id)
                        ? `
                    <button type="button" class="loan-compare" data-compare-${loans ? "loan" : "deposit"}="${esc(id)}"></button>`
                        : ""
                }
            </div>
        </li>`;
}

export function showProduct(row, loans) {
    const id = productId(row, loans);
    const url = getSafeURL(loans ? row.urlLoan : row.urlDeposit);
    // The API names the opening minimum for deposits "maxAmount".
    const fields = [
        ["common.type", loans ? categoryLabel(row.loanTypeDescription) : productTitle(row, false)],
        ["common.currency", formatCurrency(row.currencyDescription)],
        [loans ? "loan.maxAmount" : "deposit.minimum", money(row)],
        [loans ? "loan.maxTerm" : "common.term", termLabel(termValue(row))],
        ["loan.nominalRate", percent(row.nominalInterestRate)],
        ["loan.rateType", categoryLabel(rateType(row))],
    ];
    if (loans) {
        fields.push(
            ["loan.totalCost", percent(row.totalCostRate)],
            ["finder.incomeBank", categoryLabel(row.incomeTypeDescription)],
            ["loan.isSecured", formatBoolean(row.isLoanSecured)],
            ["loan.fxClause", formatBoolean(row.foreignExchangeClause)]
        );
    }
    if (row.timestamp)
        fields.push([
            "common.updated",
            formatDate(row.timestamp, {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
            }),
        ]);

    document.getElementById("detail-title").textContent =
        productTitle(row, loans) + (present(id) ? ` · #${id}` : "");
    document.getElementById("detail-body").innerHTML = `
        <dl>${fields.map(([key, value]) => metric(key, present(value) ? value : "—")).join("")}</dl>
        <h3>${t("finder.original")}</h3>
        <p class="bank-terms" dir="auto">${esc(row.additionalData || t("compare.noAdditional"))}</p>
        ${
            url
                ? `<a class="loan-action" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
            ${t("calculator.more")} <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
        </a>`
                : ""
        }`;
}
