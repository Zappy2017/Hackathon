import { t } from "../../core/i18n.js";
import { depositLabels } from "../deposits.js";

export function renderHeading(isDeposit) {
    const title = t(isDeposit ? "deposit.compare" : "compare.title");
    const labels = depositLabels();

    document.title = `${title} | Sporedi+`;
    document.getElementById("comparison-title").textContent = title;
    document.getElementById("comparison-label").textContent = isDeposit
        ? labels.label
        : t("compare.label");
    document.getElementById("comparison-intro").textContent = isDeposit
        ? labels.intro
        : t("compare.intro");
}
