import { t } from "../../core/i18n.js";

export function renderDisclaimer(container) {
    container.innerHTML = `<p>${t("compare.disclaimer")}</p>`;
}
