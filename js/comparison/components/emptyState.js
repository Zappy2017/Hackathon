"use strict";

import { escapeHTML } from "../../core/helpers.js";
import { getLoans } from "../../api.js";

export function renderEmptyState(containers, title, message, icon) {
    containers.products.innerHTML = `
        <div class="comparison-empty">
            <i class="${icon}"></i>
            <h2>${escapeHTML(title)}</h2>
            <p>${escapeHTML(message)}</p>

            <div class="loan-picker" aria-live="polite">
                <p>Се вчитуваат кредитите…</p>
            </div>

            <a href="index.html" class="back-link">
                <i class="fa-solid fa-arrow-left"></i>
                Назад кон пребарување
            </a>
        </div>
    `;

    containers.summary.innerHTML = "";
    containers.sections.innerHTML = "";
    containers.additional.innerHTML = "";
    containers.disclaimer.innerHTML = "";
    containers.footer.innerHTML = "";

    renderLoanTable(containers.products.querySelector(".loan-picker"));
}

// Same key as compare.js
function readSelectedIds() {
    try {
        const ids = JSON.parse(localStorage.getItem("compareLoanIds"));
        return Array.isArray(ids) ? ids.slice(0, 2).map(String) : [];
    } catch {
        return [];
    }
}

function redirectIfComplete() {
    const [loan1, loan2] = readSelectedIds();
    if (!loan1 || !loan2) return;

    // Don't reload forever if we're already on this comparison
    const params = new URLSearchParams(location.search);
    if (params.get("loan1") === loan1 && params.get("loan2") === loan2) return;

    location.replace("comparison.html?" + new URLSearchParams({ loan1, loan2 }));
}

async function renderLoanTable(target) {
    try {
        const { isSuccess, data: loans } = await getLoans();

        // The view may have been re-rendered while we were waiting
        if (!target.isConnected) return;

        if (!isSuccess) throw new Error("getLoans was not successful");

        if (!loans?.length) {
            target.innerHTML = "<p>Нема достапни кредити.</p>";
            return;
        }

        target.innerHTML = `
            <table class="loan-table">
                <caption></caption>
                <thead>
                    <tr>
                        <th scope="col">Банка</th>
                        <th scope="col">Кредит</th>
                        <th scope="col">Максимален износ</th>
                        <th scope="col">Рок</th>
                        <th scope="col">Номинална каматна стапка</th>
                        <th scope="col">СВТ</th>
                    </tr>
                </thead>
                <tbody>
                    ${loans
                        .map(
                            (loan) => `
                        <tr tabindex="0">
                            <td>${formatCell(loan.bankDescription)}</td>
                            <td>${formatCell(loan.loanTypeDescription)}</td>
                            <td>${formatCell(loan.maxAmount?.toLocaleString("mk-MK"), ` ${escapeHTML(loan.currencyDescription ?? "")}`)}</td>
                            <td>${formatCell(loan.deadlineMonths, " мес.")}</td>
                            <td>${formatCell(loan.nominalInterestRate?.toFixed(2), "%")}</td>
                            <td>${formatCell(loan.totalCostRate?.toFixed(2), "%")}</td>
                        </tr>
                    `
                        )
                        .join("")}
                </tbody>
            </table>
        `;

        const caption = target.querySelector("caption");
        const rows = target.querySelectorAll("tbody tr");

        const update = () => {
            // The pill or another tab may have changed the selection
            if (!target.isConnected) {
                window.removeEventListener("compare:change", update);
                window.removeEventListener("storage", update);
                return;
            }

            const selected = readSelectedIds();
            caption.textContent = `Изберете два различни кредита (избрани: ${selected.length} од 2)`;

            rows.forEach((row, index) => {
                const isSelected = selected.includes(String(loans[index].loanId));

                row.classList.toggle("is-selected", isSelected);
                row.setAttribute("aria-selected", isSelected);
                row.setAttribute("aria-disabled", !isSelected && selected.length >= 2);
            });
        };

        rows.forEach((row, index) => {
            const select = () => {
                const id = String(loans[index].loanId);

                // Clicking a picked loan again removes it
                if (readSelectedIds().includes(id)) {
                    window.removeFromCompare(id);
                    update();
                } else {
                    window.addToCompare(id);
                    update();
                    redirectIfComplete();
                }
            };

            row.addEventListener("click", select);
            row.addEventListener("keydown", (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;

                event.preventDefault();
                select();
            });
        });

        // Drop saved loans that no longer exist
        const available = new Set(loans.map((loan) => String(loan.loanId)));
        readSelectedIds()
            .filter((id) => !available.has(id))
            .forEach((id) => window.removeFromCompare(id));

        window.addEventListener("compare:change", update);
        window.addEventListener("storage", update);
        update();
        redirectIfComplete();
    } catch (error) {
        console.error("Failed to load loans:", error);

        if (target.isConnected) {
            target.innerHTML = "<p>Кредитите не може да се вчитаат. Освежете ја страницата.</p>";
        }
    }
}

function formatCell(value, suffix = "") {
    if (value === undefined || value === null || value === "") return "—";

    return escapeHTML(String(value)) + suffix;
}
