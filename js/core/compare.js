"use strict";

import { getBanks, getBankById, getLoans } from "../api.js";

let loansRequest;
let banksRequest;

async function unwrap(request) {
    const response = await request;
    if (!response?.isSuccess) throw new Error("API request failed");
    return response.data;
}

async function getLoanData(loanId) {
    // fetch each list once and reuse it; retry next time if it fails
    loansRequest ??= unwrap(getLoans()).catch((error) => {
        loansRequest = undefined;
        throw error;
    });
    banksRequest ??= unwrap(getBanks()).catch((error) => {
        banksRequest = undefined;
        throw error;
    });

    const [loans, banks] = await Promise.all([loansRequest, banksRequest]);

    // stored IDs are strings, API IDs are numbers
    const loan = loans.find((l) => String(l.loanId) === String(loanId));
    if (!loan) return null;

    // loans have no bankId, so match on the bank's full name
    const bank = banks.find((b) => b.description === loan.bankDescription);
    if (!bank) return null;

    const details = await unwrap(getBankById(bank.bankId));
    const logo = details.logoBase64 || details.logo;

    return {
        bankName: bank.shortName,
        logo: logo ? `data:image/png;base64,${logo}` : "",
    };
}

window.getLoanData = getLoanData;

/* compare-pill.js: load after `components`, toast.js and getLoanData */
components.comparePill = `
    <aside class="compare-pill" aria-label="Loans to compare" hidden>
        ${[0, 1]
            .map(
                () => `
            <div class="compare-pill-item">
                <img alt="" class="compare-pill-logo">
                <div class="compare-pill-info">
                    <span class="compare-pill-bank"></span>
                    <span class="compare-pill-id"></span>
                </div>
            </div>
        `
            )
            .join("")}
        <button type="button" class="compare-pill-go">Compare &rarr;</button>
        <button type="button" class="compare-pill-close" aria-label="Clear selection">&times;</button>
    </aside>
`;

(function () {
    const KEY = "compareLoanIds";
    let renderCount = 0;

    function readIds() {
        try {
            const ids = JSON.parse(localStorage.getItem(KEY));
            return Array.isArray(ids) ? ids.slice(0, 2) : [];
        } catch {
            return [];
        }
    }

    function writeIds(ids) {
        try {
            localStorage.setItem(KEY, JSON.stringify(ids));
        } catch {
            window.showToast("Couldn't save your selection.");
        }
        renderComparePill();
    }

    async function renderComparePill() {
        const pill = document.querySelector(".compare-pill");
        if (!pill) return;

        const current = ++renderCount;
        const ids = readIds();

        // State 0: nothing selected
        if (!ids.length) {
            pill.hidden = true;
            return;
        }

        // getLoanData may be sync or async
        const loans = await Promise.all(
            ids.map(async (id) => {
                try {
                    return await window.getLoanData(id);
                } catch {
                    return null;
                }
            })
        );
        if (current !== renderCount) return; // a newer render has started

        pill.querySelectorAll(".compare-pill-item").forEach((item, i) => {
            const id = ids[i];
            const loan = loans[i];
            const logo = item.querySelector(".compare-pill-logo");

            item.classList.toggle("empty", !id);
            if (loan?.logo) logo.src = loan.logo;
            else logo.removeAttribute("src");

            item.querySelector(".compare-pill-bank").textContent = id
                ? loan?.bankName || "Unknown bank"
                : "Pick another loan";
            item.querySelector(".compare-pill-id").textContent = id || "";
        });

        // State 1: button disabled. State 2: ready.
        pill.querySelector(".compare-pill-go").disabled = ids.length < 2;
        pill.hidden = false;
    }

    function addToCompare(loanId) {
        const id = String(loanId);
        const ids = readIds();
        if (ids.includes(id)) return window.showToast("That loan is already selected.", "info");
        if (ids.length >= 2) return window.showToast("You can compare two loans at a time.");
        writeIds([...ids, id]);
    }

    function removeFromCompare(loanId) {
        writeIds(readIds().filter((id) => id !== String(loanId)));
    }

    document.body.insertAdjacentHTML("beforeend", components.comparePill);
    const pill = document.querySelector(".compare-pill");

    pill.querySelector(".compare-pill-close").addEventListener("click", () => writeIds([]));
    pill.querySelector(".compare-pill-go").addEventListener("click", () => {
        const [loan1, loan2] = readIds();
        if (!loan1 || !loan2) return;

        location.href = "comparison.html?" + new URLSearchParams({ loan1, loan2 });
    });
    window.addEventListener("storage", renderComparePill); // other tabs

    Object.assign(window, { renderComparePill, addToCompare, removeFromCompare });
    renderComparePill();
})();

export const addToCompare = (loanId) => window.addToCompare(loanId);
