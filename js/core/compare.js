"use strict";

import * as api from "../api.js";
import { t } from "./i18n.js";

const requests = {};

async function unwrap(request) {
    const response = await request;
    if (!response?.isSuccess) throw new Error("API request failed");
    return response.data;
}

// fetch each list once and reuse it; retry next time if it fails
function fetchOnce(name) {
    requests[name] ??= unwrap(api[name]()).catch((error) => {
        delete requests[name];
        throw error;
    });
    return requests[name];
}

async function getItemData(listName, idField, itemId) {
    const [items, banks] = await Promise.all([fetchOnce(listName), fetchOnce("getBanks")]);

    // stored IDs are strings, API IDs are numbers
    const item = items.find((i) => String(i[idField]) === String(itemId));
    if (!item) return null;

    // items have no bankId, so match on the bank's full name
    const bank = banks.find((b) => b.description === item.bankDescription);
    if (!bank) return null;

    const details = await unwrap(api.getBankById(bank.bankId));
    const logo = details.logoBase64 || details.logo;

    return {
        bankName: bank.shortName,
        logo: logo ? `data:image/png;base64,${logo}` : "",
    };
}

window.getLoanData = (id) => getItemData("getLoans", "loanId", id);
window.getDepositData = (id) => getItemData("getDeposits", "depozitId", id);

const comparePill = `
    <aside class="compare-pill" data-i18n-aria-label="compare.pill" aria-label="${t("compare.pill")}" hidden>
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

(function () {
    const KEYS = { loan: "compareLoanIds", deposit: "compareDepositIds" };
    let renderCount = 0;

    function readIds(type) {
        try {
            const ids = JSON.parse(localStorage.getItem(KEYS[type]));
            return Array.isArray(ids) ? ids.slice(0, 2) : [];
        } catch {
            return [];
        }
    }

    // only one type can be selected at a time; loan is the default
    function readSelection() {
        const loanIds = readIds("loan");
        if (loanIds.length) return { type: "loan", ids: loanIds };

        const depositIds = readIds("deposit");
        if (depositIds.length) return { type: "deposit", ids: depositIds };

        return { type: "loan", ids: [] };
    }

    function showMessage(key, type) {
        const toast = window.showToast(t(key), type);
        toast.dataset.i18n = key;
    }

    function writeIds(type, ids) {
        try {
            localStorage.setItem(KEYS[type], JSON.stringify(ids));
        } catch {
            showMessage("compare.storageError");
        }
        window.dispatchEvent(new Event("compare:change"));
        renderComparePill();
    }

    async function renderComparePill() {
        const pill = document.querySelector(".compare-pill");
        if (!pill) return;

        const current = ++renderCount;
        const { type, ids } = readSelection();

        // State 0: nothing selected
        if (!ids.length) {
            pill.hidden = true;
            return;
        }

        const getData = type === "deposit" ? window.getDepositData : window.getLoanData;

        // getData may be sync or async
        const items = await Promise.all(
            ids.map(async (id) => {
                try {
                    return await getData(id);
                } catch {
                    return null;
                }
            })
        );
        if (current !== renderCount) return; // a newer render has started

        pill.querySelectorAll(".compare-pill-item").forEach((element, i) => {
            const id = ids[i];
            const data = items[i];
            const logo = element.querySelector(".compare-pill-logo");

            element.classList.toggle("empty", !id);
            if (data?.logo) logo.src = data.logo;
            else logo.removeAttribute("src");

            const bank = element.querySelector(".compare-pill-bank");
            if (data?.bankName) {
                delete bank.dataset.i18n;
                bank.textContent = data.bankName;
            } else {
                bank.dataset.i18n = id ? "compare.unknown" : "compare.pickAnother";
                bank.textContent = t(bank.dataset.i18n);
            }
            element.querySelector(".compare-pill-id").textContent = id || "";
        });

        // State 1: button disabled. State 2: ready.
        pill.querySelector(".compare-pill-go").disabled = ids.length < 2;
        pill.hidden = false;
    }

    function addToCompare(itemId, type = "loan") {
        if (!Object.hasOwn(KEYS, type)) throw new Error(`Unknown compare type: ${type}`);

        const id = String(itemId);
        const selection = readSelection();
        if (selection.ids.length && selection.type !== type) return showMessage("compare.mixed");

        const ids = readIds(type);
        if (ids.includes(id)) return showMessage("compare.duplicate", "info");
        if (ids.length >= 2) return showMessage("compare.limit");
        writeIds(type, [...ids, id]);
    }

    function removeFromCompare(itemId, type = "loan") {
        writeIds(
            type,
            readIds(type).filter((id) => id !== String(itemId))
        );
    }

    document.body.insertAdjacentHTML("beforeend", comparePill);
    const pill = document.querySelector(".compare-pill");

    pill.querySelector(".compare-pill-close").addEventListener("click", () => {
        writeIds(readSelection().type, []);
    });
    pill.querySelector(".compare-pill-go").addEventListener("click", () => {
        const { type, ids } = readSelection();
        const [first, second] = ids;
        if (!first || !second) return;

        // loan1 & loan2, or deposit1 & deposit2
        location.href =
            "comparison.html?" + new URLSearchParams({ [`${type}1`]: first, [`${type}2`]: second });
    });
    function renderComparePill() {
        return render(readIds().map((id) => ({ id })));
    }

    window.addEventListener("storage", (event) => {
        if (event.key === null || Object.values(KEYS).includes(event.key)) renderComparePill();
    });

    Object.assign(window, { renderComparePill, addToCompare, removeFromCompare });
    renderComparePill();
}

// Deposit selections belong to the current calculator inputs, independent of saved loans.
if (!document.getElementById("deposit-calculator")) initLoanCompare();

export const addToCompare = (itemId, type) => window.addToCompare(itemId, type);
