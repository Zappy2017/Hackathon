import { t } from "../../core/i18n.js";
import { depositLabels } from "../deposits.js";

export function renderDisclaimer(container, isDeposit) {
    const text = isDeposit ? depositLabels().disclaimer : t("compare.disclaimer");
    container.innerHTML = `<p>${text}</p>`;
}
