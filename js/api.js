// api.js - client for https://sporedi.nbrm.mk/to/api/public/
//
// Every function is used like a GET with params, e.g. getDeposits({ BankId: 3 }).
// The "POST" endpoints are called with a JSON body internally (empty {} = no filters).

"use strict";

const BASE_URL = "https://sporedi.nbrm.mk/to/api/public/";

// Remove undefined/null/"" values so they don't get sent as filters
function clean(params = {}) {
    return Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    );
}

async function request(path, { method = "GET", body } = {}) {
    const res = await fetch(BASE_URL + path, {
        method,
        headers: {
            Accept: "application/json",
            ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
        },
        body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    });

    if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`NBRM API ${method} ${path} failed: ${res.status} ${text}`);
    }
    return res.json();
}

// GET wrapper that is really a POST with the params as JSON body
const postAsGet = (path, params) => request(path, { method: "POST", body: clean(params) });

// ---------- Real GET endpoints ----------

export const getLoanDeadlineMonths = () => request("loanDeadlineMonths");
export const getDepositDeadlineMonths = () => request("depositDeadlineMonths");
export const getIncomeTypes = () => request("incomeType");
export const getBankById = (bankId) => request(`bank/${encodeURIComponent(bankId)}`);

// ---------- "GET-style" calls that are POST under the hood ----------

// params: { BankId, IsActive }
export const getBanks = (params) => postAsGet("bank", params);

// params: { currencyId, description, iso, num, isActive }
export const getCurrencies = (params) => postAsGet("currency", params);

// params: { interesetRateTypeId, description, isActive }
export const getInterestRateTypes = (params) => postAsGet("interestRateType", params);

// params: { loanTypeId, description, isActive }
export const getLoanTypes = (params) => postAsGet("loanType", params);

// Converts a select value ("240") to a number, leaving empty values alone
const toNumber = (value) =>
    value === undefined || value === null || value === "" ? undefined : Number(value);

// Converts "true"/"false" from a select to a real boolean
const toBoolean = (value) =>
    value === undefined || value === null || value === "" ? undefined : String(value) === "true";

export const getLoans = ({
    loanTypeId,
    interesetRateTypeId, // spelled this way in the API
    currencyId,
    deadlineMonths,
    incomeTypeId,
    isLoanSecured,
} = {}) =>
    postAsGet("loan", {
        loanTypeId,
        interesetRateTypeId,
        currencyId,
        deadlineMonths: toNumber(deadlineMonths),
        incomeTypeId,
        isLoanSecured: toBoolean(isLoanSecured),
    });

export const getDeposits = ({ interesetRateTypeId, currencyId, deadlineMonths } = {}) =>
    postAsGet("deposit", {
        interesetRateTypeId,
        currencyId,
        deadlineMonths: toNumber(deadlineMonths),
    });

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
