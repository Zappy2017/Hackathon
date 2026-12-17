import { categoryLabel, onLanguageChange, t } from "../../core/i18n.js";
import { formatAmount, formatNumber, formatPercentage } from "../../core/formatting.js";
import { getLoans } from "../../api.js";

export function renderEmptyState(containers, title, message, icon) {
    containers.products.innerHTML = `
        <div class="comparison-empty">
            <i class="${icon}"></i>
            <h2 data-i18n="${title}">${t(title)}</h2>
            <p data-i18n="${message}">${t(message)}</p>

            <div class="loan-picker" aria-live="polite">
                <p data-i18n="loan.loading">${t("loan.loading")}</p>
            </div>

            <a href="index.html" class="back-link">
                <i class="fa-solid fa-arrow-left"></i>
                <span data-i18n="common.back">${t("common.back")}</span>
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
            target.innerHTML = `<p data-i18n="compare.noLoans">${t("compare.noLoans")}</p>`;
            return;
        }

        const headings = [
            "common.bank", "common.loan", "loan.maxAmount",
            "common.term", "loan.nominalRate", "loan.totalCostShort",
        ];
        target.innerHTML = `
            <table class="loan-table">
                <caption></caption>
                <thead><tr>${headings.map(() => '<th scope="col"></th>').join("")}</tr></thead>
                <tbody>
                    ${loans.map(() => `<tr tabindex="0">${"<td></td>".repeat(headings.length)}</tr>`).join("")}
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
            caption.textContent = t("compare.selection", { count: selected.length });

            rows.forEach((row, index) => {
                const isSelected = selected.includes(String(loans[index].loanId));

                row.classList.toggle("is-selected", isSelected);
                row.setAttribute("aria-selected", isSelected);
                row.setAttribute("aria-disabled", !isSelected && selected.length >= 2);
            });
        };

        function renderTable() {
            const labels = headings.map((key) => t(key));
            target.querySelectorAll("th").forEach((header, i) => {
                header.textContent = labels[i];
            });

            rows.forEach((row, index) => {
                const loan = loans[index];
                const values = [
                    loan.bankDescription,
                    categoryLabel(loan.loanTypeDescription),
                    formatAmount(loan.maxAmount, loan.currencyDescription),
                    loan.deadlineMonths == null ? "—" :
                        t("common.monthsShort", { count: formatNumber(loan.deadlineMonths) }),
                    formatPercentage(loan.nominalInterestRate, 2),
                    formatPercentage(loan.totalCostRate, 2),
                ];
                values.forEach((value, i) => {
                    row.cells[i].textContent = value || "—";
                    if (i >= 2) row.cells[i].dataset.label = labels[i];
                });
            });
            update();
        }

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
        renderTable();
        onLanguageChange(renderTable);
        redirectIfComplete();
    } catch (error) {
        console.error("Failed to load loans:", error);

        if (target.isConnected) {
            target.innerHTML = `<p data-i18n="compare.refresh">${t("compare.refresh")}</p>`;
        }
    }
}
