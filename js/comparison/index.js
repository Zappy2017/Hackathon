import { onLanguageChange } from "../core/i18n.js";

import { getLoans } from "../api.js";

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

const loanId1 = params.get("loan1");
const loanId2 = params.get("loan2");

// Main

async function initializeComparison() {
    if (!loanId1 || !loanId2) {
        renderEmptyState(
            containers,
            "compare.select",
            "compare.instructions",
            "fa-solid fa-scale-balanced"
        );

        return;
    }

    if (loanId1 === loanId2) {
        renderEmptyState(
            containers,
            "compare.same",
            "compare.instructions",
            "fa-solid fa-scale-balanced"
        );

        return;
    }

    try {
        const response = await getLoans();

        const loans = Array.isArray(response) ? response : response?.data;

        if (!Array.isArray(loans)) {
            throw new Error("Unexpected response from the loans API");
        }

        const loan1 = loans.find((loan) => String(loan.loanId) === loanId1);

        const loan2 = loans.find((loan) => String(loan.loanId) === loanId2);

        if (!loan1 || !loan2) {
            renderEmptyState(containers, "compare.error", "compare.missing", "fa-solid fa-triangle-exclamation");
            return;
        }

        function render() {
            renderProductCards(containers.products, loan1, loan2);
            renderSummary(containers.summary, loan1, loan2);
            renderSections(containers.sections, loan1, loan2);
            renderAdditionalInformation(containers.additional, loan1, loan2);
            renderDisclaimer(containers.disclaimer);
            renderFooter(containers.footer, loan1, loan2);
        }
        render();
        onLanguageChange(render);
    } catch (error) {
        console.error("Comparison error:", error);

        renderEmptyState(
            containers,
            "compare.error",
            "loan.loadError",
            "fa-solid fa-triangle-exclamation"
        );
    }
}

initializeComparison();
