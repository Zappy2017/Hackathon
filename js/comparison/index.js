import { onLanguageChange } from "../core/i18n.js";

import { getDeposits, getLoans } from "../api.js";

import { renderHeading } from "./components/heading.js";
import { renderProductCards } from "./components/products.js";
import { renderSummary } from "./components/summary.js";
import { renderSections } from "./components/sections.js";
import { renderAdditionalInformation } from "./components/additional.js";
import { renderDisclaimer } from "./components/disclaimer.js";
import { renderFooter } from "./components/footer.js";
import { renderEmptyState } from "./components/emptyState.js";

// DOM elements

const containers = {
    products: document.getElementById("comparison-products"),
    summary: document.getElementById("comparison-summary"),
    sections: document.getElementById("comparison-sections"),
    additional: document.getElementById("comparison-additional"),
    disclaimer: document.getElementById("comparison-disclaimer"),
    footer: document.getElementById("comparison-footer"),
};

// URL parameters

const params = new URLSearchParams(window.location.search);

const depositIds = [params.get("deposit1"), params.get("deposit2")];
const isDeposit = depositIds.every(Boolean);
const [id1, id2] = isDeposit ? depositIds : [params.get("loan1"), params.get("loan2")];

// Main

async function initializeComparison() {
    if (!id1 || !id2) {
        return renderEmptyState(containers, "select", isDeposit);
    }

    if (id1 === id2) {
        return renderEmptyState(containers, "same", isDeposit);
    }

    renderHeading(isDeposit);

    try {
        const response = isDeposit ? await getDeposits() : await getLoans();
        const products = Array.isArray(response) ? response : response?.data;

        if (response?.isSuccess === false || !Array.isArray(products)) {
            throw new Error("Unexpected response from the comparison API");
        }

        const findProduct = (id) =>
            products.find((product) => {
                const productId = isDeposit
                    ? (product.depozitId ?? product.depositId)
                    : product.loanId;
                return productId != null && String(productId) === id;
            });
        const first = findProduct(id1);
        const second = findProduct(id2);

        if (!first || !second) {
            return renderEmptyState(containers, "missing", isDeposit);
        }

        function render() {
            renderHeading(isDeposit);
            renderProductCards(containers.products, first, second, isDeposit);
            renderSummary(containers.summary, first, second, isDeposit);
            renderSections(containers.sections, first, second, isDeposit);
            renderAdditionalInformation(containers.additional, first, second);
            renderDisclaimer(containers.disclaimer, isDeposit);
            renderFooter(containers.footer, first, second, isDeposit);
        }
        render();
        onLanguageChange(render);
    } catch (error) {
        console.error("Comparison error:", error);

        renderEmptyState(containers, "loadError", isDeposit);
    }
}

initializeComparison();
