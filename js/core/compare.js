"use strict";

import * as api from "../api.js";
import { getBankBranding } from "./bankLogo.js";
import { t } from "./i18n.js";

const requests = {};
const KEYS = { loan: "compareLoanIds", deposit: "compareDepositIds" };

function readIds(type) {
    try {
        const ids = JSON.parse(localStorage.getItem(KEYS[type]));
        return Array.isArray(ids) ? ids.slice(0, 2).map(String) : [];
    } catch {
        return [];
    }
}

// Offer lists replace their cards on every filter change. Bind clicks once
// and return a function to restore the selection after each render.
export function bindCompareButtons(list, type) {
    const attribute = `data-compare-${type}`;
    const selector = `[${attribute}]`;
    function sync() {
        const selected = readIds(type);
        list.querySelectorAll(selector).forEach((button) => {
            const active = selected.includes(button.getAttribute(attribute));
            button.setAttribute("aria-pressed", String(active));
            button.textContent = t(active ? "finder.remove" : "nav.compare");
        });
    }

    list.addEventListener("click", (event) => {
        const button = event.target.closest(selector);
        if (!button) return;
        const id = button.getAttribute(attribute);
        if (readIds(type).includes(id)) window.removeFromCompare(id, type);
        else window.addToCompare(id, type);
    });
    window.addEventListener("compare:change", sync);
    window.addEventListener("storage", sync);
    return sync;
}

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

async function getItemData(listName, getId, itemId) {
    const items = await fetchOnce(listName);

    // stored IDs are strings, API IDs are numbers
    const item = items.find((i) => String(getId(i)) === String(itemId));
    return getBankBranding(item?.bankDescription);
}

window.getLoanData = (id) => getItemData("getLoans", (loan) => loan.loanId, id);
window.getDepositData = (id) =>
    getItemData("getDeposits", (deposit) => deposit.depozitId ?? deposit.depositId, id);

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
    </aside>
`;

(function () {
    let renderCount = 0;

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

        const deposits = type === "deposit";
        const getData = deposits ? window.getDepositData : window.getLoanData;
        const placeholder = deposits ? "deposit.pickAnother" : "compare.pickAnother";
        pill.dataset.i18nAriaLabel = deposits ? "deposit.compare" : "compare.pill";
        pill.setAttribute("aria-label", t(pill.dataset.i18nAriaLabel));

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
                bank.dataset.i18n = id ? "compare.unknown" : placeholder;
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
        if (ids.includes(id))
            return showMessage(
                type === "deposit" ? "deposit.duplicate" : "compare.duplicate",
                "info"
            );
        if (ids.length >= 2)
            return showMessage(type === "deposit" ? "deposit.limit" : "compare.limit");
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
    window.addEventListener("storage", (event) => {
        if (event.key === null || Object.values(KEYS).includes(event.key)) renderComparePill();
    });

    Object.assign(window, { renderComparePill, addToCompare, removeFromCompare });
    renderComparePill();
})();

export const addToCompare = (itemId, type) => window.addToCompare(itemId, type);
