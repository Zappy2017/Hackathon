"use strict";

import { getBanks, getBankById, getLoans } from "../api.js";
import { t } from "./i18n.js";

let loansRequest;
let banksRequest;
const logoRequests = new Map();

async function unwrap(request) {
    const response = await request;
    if (!response?.isSuccess) throw new Error("API request failed");
    return response.data;
}

// Loan and deposit records identify their bank by its full name.
async function getBankData(description) {
    if (!description) return null;
    banksRequest ??= unwrap(getBanks()).catch((error) => {
        banksRequest = undefined;
        throw error;
    });
    const banks = await banksRequest;
    const bank = banks.find((b) => b.description === description);
    if (!bank) return { bankName: description };

    const id = bank.bankId;
    if (!logoRequests.has(id)) {
        const request = unwrap(getBankById(id)).then((details) => {
            const logo = details.logoBase64 || details.logo;
            return logo ? `data:image/png;base64,${logo}` : "";
        }).catch(() => {
            logoRequests.delete(id);
            return "";
        });
        logoRequests.set(id, request);
    }
    return { bankName: bank.shortName || description, logo: await logoRequests.get(id) };
}

async function getLoanData(loanId) {
    // fetch each list once and reuse it; retry next time if it fails
    loansRequest ??= unwrap(getLoans()).catch((error) => {
        loansRequest = undefined;
        throw error;
    });
    const loans = await loansRequest;
    const loan = loans.find((l) => String(l.loanId) === String(loanId));
    return getBankData(loan?.bankDescription);
}

const slot = `
    <div class="compare-pill-item">
        <img alt="" class="compare-pill-logo">
        <div class="compare-pill-info">
            <span class="compare-pill-bank"></span>
            <span class="compare-pill-id"></span>
        </div>
    </div>
`;

export function createComparePill({ type, onCompare, onClear }) {
    const deposits = type === "deposit";
    const label = deposits ? "deposit.compare" : "compare.pill";
    const placeholder = deposits ? "deposit.pickAnother" : "compare.pickAnother";
    const pill = document.createElement("aside");
    pill.className = "compare-pill";
    pill.hidden = true;
    pill.dataset.i18nAriaLabel = label;
    pill.setAttribute("aria-label", t(label));
    pill.setAttribute("aria-live", "polite");
    pill.innerHTML = `
        ${slot.repeat(2)}
        <button type="button" class="compare-pill-go"><span data-i18n="nav.compare">${t("nav.compare")}</span> &rarr;</button>
        <button type="button" class="compare-pill-close" data-i18n-aria-label="compare.clear" aria-label="${t("compare.clear")}">&times;</button>
    `;
    const slots = [...pill.querySelectorAll(".compare-pill-item")];
    const go = pill.querySelector(".compare-pill-go");
    if (deposits) go.setAttribute("aria-haspopup", "dialog");
    go.addEventListener("click", onCompare);
    pill.querySelector(".compare-pill-close").addEventListener("click", onClear);
    document.body.append(pill);

    // Show IDs and available bank names immediately. Logo requests must never
    // block comparison or overwrite a more recent selection.
    let selection = [];
    return function render(items) {
        const previous = selection;
        selection = items;
        pill.hidden = items.length === 0;
        go.disabled = items.length !== 2;
        return Promise.all(slots.map(async (element, index) => {
            const item = items[index];
            if (item && item === previous[index]) return;
            const logo = element.querySelector(".compare-pill-logo");
            const bank = element.querySelector(".compare-pill-bank");
            element.classList.toggle("empty", !item);
            element.querySelector(".compare-pill-id").textContent = item?.id ?? "";
            logo.removeAttribute("src");
            if (item?.bank) {
                delete bank.dataset.i18n;
                bank.textContent = item.bank;
            } else {
                bank.dataset.i18n = item ? "compare.unknown" : placeholder;
                bank.textContent = t(bank.dataset.i18n);
            }
            if (!item) return;
            try {
                const data = await (deposits ? getBankData(item.bank) : window.getLoanData(item.id));
                if (selection[index] !== item || !data) return;
                if (data.bankName) {
                    delete bank.dataset.i18n;
                    bank.textContent = data.bankName;
                }
                if (data.logo) logo.src = data.logo;
            } catch {
                // Keep the offer ID and any name already provided by the calculator.
            }
        }));
    };
}

function initLoanCompare() {
    const KEY = "compareLoanIds";
    window.getLoanData = getLoanData;

    function readIds() {
        try {
            const ids = JSON.parse(localStorage.getItem(KEY));
            return Array.isArray(ids) ? ids.slice(0, 2) : [];
        } catch {
            return [];
        }
    }

    function showMessage(key, type) {
        const toast = window.showToast(t(key), type);
        toast.dataset.i18n = key;
    }

    function writeIds(ids) {
        try {
            localStorage.setItem(KEY, JSON.stringify(ids));
        } catch {
            showMessage("compare.storageError");
        }
        window.dispatchEvent(new Event("compare:change"));
        renderComparePill();
    }

    function addToCompare(loanId) {
        const id = String(loanId);
        const ids = readIds();
        if (ids.includes(id)) return showMessage("compare.duplicate", "info");
        if (ids.length >= 2) return showMessage("compare.limit");
        writeIds([...ids, id]);
    }

    function removeFromCompare(loanId) {
        writeIds(readIds().filter((id) => id !== String(loanId)));
    }

    const render = createComparePill({
        type: "loan",
        onClear: () => writeIds([]),
        onCompare() {
            const [loan1, loan2] = readIds();
            if (loan1 && loan2) location.href = "comparison.html?" + new URLSearchParams({ loan1, loan2 });
        },
    });
    function renderComparePill() {
        return render(readIds().map((id) => ({ id })));
    }

    window.addEventListener("storage", (event) => {
        if (event.key === KEY || event.key === null) renderComparePill();
    });

    Object.assign(window, { renderComparePill, addToCompare, removeFromCompare });
    renderComparePill();
}

// Deposit selections belong to the current calculator inputs, independent of saved loans.
if (!document.getElementById("deposit-calculator")) initLoanCompare();

export const addToCompare = (loanId) => window.addToCompare(loanId);
