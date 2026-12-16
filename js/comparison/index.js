"use strict;";

import { getLoans } from "../api.js";

import { renderProductCards } from "./components/products.js";
import { renderSummary } from "./components/summary.js";
import { renderSections } from "./components/sections.js";
import { renderAdditionalInformation } from "./components/additional.js";
import { renderDisclaimer } from "./components/disclaimer.js";
import { renderFooter } from "./components/footer.js";
import { renderEmptyState } from "./components/emptyState.js";
import { addToCompare } from "../core/compare.js";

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
            "Не се избрани два кредити",
            "Вратете се на пребарувањето и изберете два кредити за споредба.",
            "fa-solid fa-scale-balanced",
            addToCompare
        );

        return;
    }

    if (loanId1 === loanId2) {
        renderEmptyState(
            containers,
            "Избрани се исти кредити",
            "За споредба треба да изберете два различни кредити.",
            "fa-solid fa-scale-balanced"
        );

        return;
    }

    try {
        const response = await getLoans();

        const loans = Array.isArray(response) ? response : response?.data;

        if (!Array.isArray(loans)) {
            throw new Error("Неочекуван формат на податоци од API.");
        }

        const loan1 = loans.find((loan) => String(loan.loanId) === loanId1);

        const loan2 = loans.find((loan) => String(loan.loanId) === loanId2);

        if (!loan1 || !loan2) {
            throw new Error("Еден или двата избрани кредити не беа пронајдени.");
        }

        // Render comparison

        renderProductCards(containers.products, loan1, loan2);
        renderSummary(containers.summary, loan1, loan2);
        renderSections(containers.sections, loan1, loan2);
        renderAdditionalInformation(containers.additional, loan1, loan2);
        renderDisclaimer(containers.disclaimer);
        renderFooter(containers.footer, loan1, loan2);
    } catch (error) {
        console.error("Comparison error:", error);

        renderEmptyState(
            containers,
            "Грешка при вчитување",
            error.message || "Настана неочекувана грешка при вчитување на кредитите.",
            "fa-solid fa-triangle-exclamation"
        );
    }
}

initializeComparison();
