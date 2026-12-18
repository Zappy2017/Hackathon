import { t } from "./i18n.js";
import {
    formatAmount,
    formatCount,
    formatMoneyNumber,
    formatMonths,
    formatNumber,
} from "./formatting.js";

const percent = (rate) => `${formatNumber(rate, 0, 4)}%`;
const settings = new WeakMap();

function monthlyImpact({ base, value, remaining }, { type, renewal }, currency) {
    const deposit = type === "deposit";
    const increase = value - base;
    if (increase < 0.005) {
        return t(deposit ? "scenario.sameNet" : "scenario.noIncrease", {
            amount: formatAmount(base, currency, 2),
        });
    }
    // Deposit projections give net interest for the term. Only the months at the new rate contribute.
    const monthly = deposit ? increase / remaining : increase;
    if (monthly < 0.005)
        return t("scenario.termGain", { amount: formatAmount(increase, currency, 2) });
    const amount =
        currency === "MKD" && monthly >= 1
            ? formatCount("scenario.denars", Math.round(monthly), formatMoneyNumber)
            : formatAmount(monthly, currency, 2);
    if (!deposit) return t("scenario.monthlyImpact", { amount });
    return t(renewal ? "scenario.renewalImpact" : "scenario.depositImpact", { amount });
}

export function rateSimulator() {
    return `<details class="rate-simulator">
        <summary>
            <i class="fa-solid fa-arrow-trend-up" aria-hidden="true"></i>
            ${t("scenario.title")}
            <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
        </summary>
        <div class="rate-body"></div>
    </details>`;
}

// Keep each offer's slider values when the results are reordered or translated.
export function bindSimulator(panel, offer, input, scenario, sourcePanel = null) {
    const product = offer.loan ?? offer.deposit;
    const state = settings.get(product) ?? { points: 2, open: false };
    settings.set(product, state);
    const refresh = (target) =>
        render(target.querySelector(".rate-body"), scenario(offer, input), input, state);
    panel.ontoggle = () => {
        if (!sourcePanel) state.open = panel.open;
        if (panel.open) refresh(panel);
    };
    if (sourcePanel) {
        panel.oninput = () => {
            if (sourcePanel.open && sourcePanel.isConnected) refresh(sourcePanel);
        };
    }
    panel.open = Boolean(sourcePanel) || state.open;
}

function render(body, model, input, state) {
    const cash = (value) => formatAmount(value, input.currency, 2);
    if (!model) {
        body.textContent = t("scenario.unclear");
        return;
    }
    const { type, rate, initial, nextRate, fixedMonths, nextFixed, renewal } = model;
    const loan = type === "loan";
    const locked = fixedMonths >= input.months;
    const start = t(loan ? "scenario.start" : "scenario.net", {
        amount: cash(initial),
        rate: percent(rate),
    });
    if (loan && locked) {
        body.textContent = start + " " + t("scenario.fixed", { term: formatMonths(input.months) });
        return;
    }

    const adjustableTime = fixedMonths === null || (fixedMonths === 0 && input.months > 1);
    const elapsed =
        fixedMonths === null && state.elapsed === undefined
            ? ""
            : Math.min(state.elapsed ?? 0, input.months - 1);
    const scheduled = nextFixed && !renewal;
    const info = [start];
    if (renewal)
        info.push(
            t("scenario.renewal", { term: formatMonths(input.months), amount: cash(input.amount) })
        );
    else if (fixedMonths === null) info.push(t("scenario.unknownTime"));
    else if (fixedMonths > 0)
        info.push(t("scenario.fixedFor", { term: formatMonths(fixedMonths) }));
    if (!renewal && nextRate !== null) {
        info.push(
            t(scheduled ? "scenario.nextFixed" : "scenario.next", { rate: percent(nextRate) })
        );
    } else if (!renewal && fixedMonths !== 0) {
        info.push(t("scenario.unknownRate", { rate: percent(rate) }));
    }

    body.innerHTML = `
        <p>${info.join(" ")}</p>
        ${
            adjustableTime
                ? `<label class="rate-control">
            <span>${t("scenario.when")}</span>
            <input type="number" inputmode="numeric" required min="0" max="${input.months - 1}"
                   value="${elapsed}" />
        </label>`
                : ""
        }
        ${
            scheduled
                ? ""
                : `<label class="rate-control">
            <span>${t("scenario.increase")}</span>
            <b aria-hidden="true"></b>
            <input type="range" min="0" max="5" step="0.25" value="${state.points}" />
        </label>`
        }
        <div class="rate-outcome" role="status" aria-atomic="true"></div>`;

    const when = body.querySelector('input[type="number"]');
    const slider = body.querySelector('input[type="range"]');
    const outcome = body.querySelector(".rate-outcome");
    function update() {
        if (slider) {
            state.points = slider.valueAsNumber;
            body.querySelector("b").textContent = "+" + formatNumber(state.points);
            slider.setAttribute("aria-valuetext", "+" + formatNumber(state.points));
        }
        if (when) {
            when.setAttribute("aria-invalid", String(!when.validity.valid));
            if (!when.validity.valid) {
                outcome.textContent = t("scenario.invalid", { max: when.max });
                return;
            }
            state.elapsed = when.valueAsNumber;
        }
        const result = model.project(state.points, when?.valueAsNumber ?? 0);
        if (!result || !Number.isFinite(result.value)) {
            outcome.textContent = t("scenario.unclear");
            return;
        }
        const { balance, remaining, base, baseRate, newRate, value, extra, total } = result;
        const line = (text, amount) => `<div><span>${text}</span><b>${cash(amount)}</b></div>`;
        const metric = (r) =>
            t(loan ? "scenario.payment" : "scenario.earnings", { rate: percent(r) });
        outcome.innerHTML = `
            ${!scheduled ? `<strong class="rate-impact">${monthlyImpact(result, model, input.currency)}</strong>` : ""}
            ${loan ? `<p>${t("scenario.remaining", { balance: cash(balance), term: formatMonths(remaining) })}</p>` : ""}
            ${loan && !scheduled && baseRate !== newRate ? line(metric(baseRate), base) : ""}
            ${line(metric(newRate), value)}
            ${!scheduled ? line(t(loan ? "scenario.monthlyExtra" : "scenario.extraNet"), value - base) : ""}
            ${loan ? (scheduled ? "" : line(t("scenario.extraCost"), extra)) : line(t("deposit.total"), total)}`;
    }
    body.oninput = update;
    update();
}
