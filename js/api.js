// api.js - client for https://sporedi.nbrm.mk/to/api/public/
//
// Every function is used like a GET with params, e.g. getDeposits({ BankId: 3 }).
// The "POST" endpoints are called with a JSON body internally (empty {} = no filters).

const BASE_URL = "https://sporedi.nbrm.mk/to/api/public/";

// Remove undefined/null/"" values so they don't get sent as filters
function clean(params = {}) {
    return Object.fromEntries(
        Object.entries(params).filter(
            ([, v]) => v !== undefined && v !== null && v !== "",
        ),
    );
}

async function request(path, { method = "GET", body } = {}) {
    const res = await fetch(BASE_URL + path, {
        method,
        headers: {
            Accept: "application/json",
            ...(method === "POST"
                ? { "Content-Type": "application/json" }
                : {}),
        },
        body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    });

    if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(
            `NBRM API ${method} ${path} failed: ${res.status} ${text}`,
        );
    }
    return res.json();
}

// GET wrapper that is really a POST with the params as JSON body
const postAsGet = (path, params) =>
    request(path, { method: "POST", body: clean(params) });

// ---------- Real GET endpoints ----------

export const getLoanDeadlineMonths = () => request("loanDeadlineMonths");
export const getDepositDeadlineMonths = () => request("depositDeadlineMonths");
export const getIncomeTypes = () => request("incomeType");
export const getBankById = (bankId) =>
    request(`bank/${encodeURIComponent(bankId)}`);

// ---------- "GET-style" calls that are POST under the hood ----------

// params: { BankId, IsActive }
export const getBanks = (params) => postAsGet("bank", params);

// params: { currencyId, description, iso, num, isActive }
export const getCurrencies = (params) => postAsGet("currency", params);

// params: { interesetRateTypeId, description, isActive }
export const getInterestRateTypes = (params) =>
    postAsGet("interestRateType", params);

// params: { loanTypeId, description, isActive }
export const getLoanTypes = (params) => postAsGet("loanType", params);

// Response fields: loanId, bankDescription, incomeTypeDescription,
// interesetRateTypeDescription, foreignExchangeClause, loanTypeDescription,
// isLoanSecured, currencyDescription, maxAmount, deadlineMonths,
// nominalInterestRate, totalCostRate, timestamp, urlLoan
// Pass any of those field names as filters (confirm which ones the API accepts).
export const getLoans = (params) => postAsGet("loan", params);

// params: { BankId, InteresetRateTypeId, CurrencyId, MaxAmount, DeadlineMonths,
//           IsSightDeposit, NominalInterestRate, IsForeignCurrency, AdditionalData,
//           StartDate, EndDate, Page, PageSize, SortBy, SortOrder }
export const getDeposits = (params) => postAsGet("deposit", params);

export default {
    getLoanDeadlineMonths,
    getDepositDeadlineMonths,
    getIncomeTypes,
    getBankById,
    getBanks,
    getCurrencies,
    getInterestRateTypes,
    getLoanTypes,
    getLoans,
    getDeposits,
};

// Example:
// import { getDeposits, getBanks } from "./api.js";
// const banks = await getBanks();
// const deposits = await getDeposits({ BankId: banks[0].BankId, Page: 1, PageSize: 20 });
