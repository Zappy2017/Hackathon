import * as realApi from "./api.js";

/* =========================================================
   Режими
   ?demo во URL-то -> користи примерочни податоци (без API)
   ========================================================= */

const DEMO = new URLSearchParams(location.search).has("demo");

const demoApi = {
    getBanks: async () => ({
        isSuccess: true,
        data: [
            { bankId: 1, description: "Стопанска Банка АД Скопје" },
            { bankId: 2, description: "Комерцијална Банка АД Скопје" },
            { bankId: 3, description: "ТТК Банка АД Скопје" },
            { bankId: 4, description: "Шпаркасе банка АД Скопје" },
        ],
    }),
    getCurrencies: async () => ({
        isSuccess: true,
        data: [
            { currencyId: 1, description: "МКД", iso: "MKD" },
            { currencyId: 2, description: "ЕУР", iso: "EUR" },
        ],
    }),
    getDepositDeadlineMonths: async () => ({ isSuccess: true, data: [3, 6, 12, 24, 36] }),
    getDeposits: async (p) => {
        const all = [
            [1, "Стопанска Банка АД Скопје", 1, "МКД", 12, 3.3],
            [2, "Комерцијална Банка АД Скопје", 1, "МКД", 12, 3.5],
            [3, "ТТК Банка АД Скопје", 1, "МКД", 12, 3.8],
            [4, "Шпаркасе банка АД Скопје", 1, "МКД", 12, 3.1],
            [1, "Стопанска Банка АД Скопје", 2, "ЕУР", 12, 1.2],
            [3, "ТТК Банка АД Скопје", 2, "ЕУР", 12, 1.6],
            [2, "Комерцијална Банка АД Скопје", 2, "ЕУР", 12, 1.4],
        ];
        const data = all
            .filter(([b, , c, , m]) =>
                (!p.BankId || b === +p.BankId) &&
                (!p.CurrencyId || c === +p.CurrencyId) &&
                (!p.DeadlineMonths || m === +p.DeadlineMonths))
            .map(([b, bank, , cur, m, r], i) => ({
                depositId: 9000 + i,
                bankId: b,
                bankDescription: bank,
                currencyDescription: cur,
                deadlineMonths: m,
                nominalInterestRate: r,
                interesetRateTypeDescription: "Фиксна",
                maxAmount: 0,
                additionalData: "Примерочни податоци (demo).",
            }));
        return { isSuccess: true, data };
    },
};

const api = DEMO ? demoApi : realApi;

/* =========================================================
   Мапирање на одговори од API
   Единствено место што треба да се прилагоди ако имињата на
   полињата во одговорот за депозити се различни.
   ========================================================= */

const pick = (o, keys) => {
    for (const k of keys) if (o && o[k] !== undefined && o[k] !== null) return o[k];
    return undefined;
};

// Одговорот е { isSuccess, data } -> низа (поддржува и страничен облик)
function unwrap(res) {
    if (res && typeof res === "object" && "isSuccess" in res && !res.isSuccess) {
        throw new Error(res.message || "API врати isSuccess: false");
    }
    const data = res && typeof res === "object" && "data" in res ? res.data : res;
    if (Array.isArray(data)) return data;
    if (data && typeof data === "object") {
        for (const k of ["items", "data", "results", "records"]) {
            if (Array.isArray(data[k])) return data[k];
        }
    }
    return [];
}

const mapBank = (b) => ({
    id: pick(b, ["bankId", "BankId", "id"]),
    name: pick(b, ["description", "bankDescription", "name", "bankName"]) ?? "—",
});

const mapCurrency = (c) => ({
    id: pick(c, ["currencyId", "CurrencyId", "id"]),
    name: pick(c, ["description", "iso", "name"]) ?? "—",
});

const mapMonths = (m) => {
    if (typeof m === "number") return m;
    if (typeof m === "string") return parseInt(m, 10);
    return Number(pick(m, ["deadlineMonths", "months", "value", "description"]));
};

function mapDeposit(d) {
    const url = pick(d, ["urlDeposit", "urlLoan", "url", "link"]);
    return {
        id: pick(d, ["depositId", "id"]),
        bankId: pick(d, ["bankId", "BankId"]),
        bank: pick(d, ["bankDescription", "bankName", "bank"]) ?? "—",
        currency: pick(d, ["currencyDescription", "currency"]) ?? "",
        months: Number(pick(d, ["deadlineMonths", "months"])),
        rate: Number(pick(d, ["nominalInterestRate", "interestRate"])),
        maxAmount: Number(pick(d, ["maxAmount"]) ?? 0),
        rateType: pick(d, ["interesetRateTypeDescription", "interestRateTypeDescription"]) ?? "",
        extra: pick(d, ["additionalData"]) ?? "",
        sight: Boolean(pick(d, ["isSightDeposit"])),
        url: typeof url === "string" && /^https?:\/\//i.test(url) ? url : "",
        timestamp: pick(d, ["timestamp"]) ?? "",
    };
}

/* =========================================================
   Математика (чисти функции)
   Банките во РСМ кај орочени депозити пресметуваат проста
   (линеарна) камата со номинална годишна стапка.
   ========================================================= */

function calculate({ amount, months, ratePct, taxPct }) {
    const r = ratePct / 100;
    const rows = [];
    let prev = 0;
    for (let k = 1; k <= months; k++) {
        const acc = amount * r * (k / 12);
        rows.push({ month: k, monthInterest: acc - prev, accInterest: acc, balance: amount + acc });
        prev = acc;
    }
    const grossInterest = prev;
    const tax = grossInterest * (taxPct / 100);
    const netInterest = grossInterest - tax;
    return { rows, grossInterest, tax, netInterest, total: amount + netInterest };
}

/* =========================================================
   UI
   ========================================================= */

const $ = (id) => document.getElementById(id);

const state = {
    deposits: [],
    selectedId: null,
    currencyName: "",
    lastCalc: null,
};

const nf = new Intl.NumberFormat("mk-MK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt = (n) => nf.format(n);
const money = (n) => `${fmt(n)} ${state.currencyName}`.trim();

function setStatus(text, kind = "") {
    const el = $("status");
    el.textContent = text;
    el.className = "status" + (text ? " show" : "") + (kind ? " " + kind : "");
}

function fillSelect(select, items, { empty } = {}) {
    select.innerHTML = "";
    if (empty) select.add(new Option(empty, ""));
    items.forEach(({ value, label }) => select.add(new Option(label, String(value))));
    select.disabled = false;
}

function monthsLabel(m) {
    if (m % 12 === 0) {
        const y = m / 12;
        return `${m} месеци (${y} ${y === 1 ? "година" : "години"})`;
    }
    return `${m} месеци`;
}

function validate() {
    const amount = parseFloat($("amount").value);
    const tax = parseFloat($("tax").value);
    const badAmount = !(amount > 0);
    const badTax = !(tax >= 0 && tax <= 100);
    $("fieldAmount").classList.toggle("invalid", badAmount);
    $("fieldTax").classList.toggle("invalid", badTax);
    return badAmount || badTax ? null : { amount, taxPct: tax };
}

/* ---------- Иницијално вчитување ---------- */

async function init() {
    if (DEMO) setStatus("Demo режим: се прикажуваат примерочни податоци, не вистински од НБРСМ.", "demo");
    try {
        const [banksRes, curRes, monthsRes] = await Promise.all([
            api.getBanks({ IsActive: true }),
            api.getCurrencies({ isActive: true }),
            api.getDepositDeadlineMonths(),
        ]);

        const banks = unwrap(banksRes).map(mapBank).filter((b) => b.id != null);
        const currencies = unwrap(curRes).map(mapCurrency).filter((c) => c.id != null);
        const months = [...new Set(unwrap(monthsRes).map(mapMonths).filter((m) => m > 0))].sort((a, b) => a - b);

        fillSelect($("bank"), banks.map((b) => ({ value: b.id, label: b.name })), { empty: "Сите банки" });
        fillSelect($("currency"), currencies.map((c) => ({ value: c.id, label: c.name })));
        fillSelect($("term"), months.map((m) => ({ value: m, label: monthsLabel(m) })));

        // Претпочитај МКД и 12 месеци ако постојат
        const mkd = currencies.find((c) => /МКД|MKD/i.test(c.name));
        if (mkd) $("currency").value = String(mkd.id);
        if (months.includes(12)) $("term").value = "12";

        updateCurrencyName();
        $("searchBtn").disabled = false;
        await search();
    } catch (err) {
        console.error(err);
        setStatus(
            "Не успеав да ги вчитам податоците од НБРСМ. Проверете ја врската или пробајте со ?demo во URL-то. (" +
                err.message + ")",
            "error"
        );
    }
}

function updateCurrencyName() {
    const sel = $("currency");
    state.currencyName = sel.selectedOptions[0]?.textContent ?? "";
    $("amountSuffix").textContent = state.currencyName || "—";
}

/* ---------- Пребарување на понуди ---------- */

async function search() {
    const inputs = validate();
    if (!inputs) return;

    const btn = $("searchBtn");
    btn.disabled = true;
    btn.textContent = "Се бара…";
    setStatus(DEMO ? "Demo режим: се прикажуваат примерочни податоци, не вистински од НБРСМ." : "", DEMO ? "demo" : "");

    try {
        const res = await api.getDeposits({
            BankId: $("bank").value || undefined,
            CurrencyId: $("currency").value || undefined,
            DeadlineMonths: $("term").value || undefined,
            IsSightDeposit: false,
            Page: 1,
            PageSize: 100,
        });

        state.deposits = unwrap(res)
            .map(mapDeposit)
            .filter((d) => d.rate >= 0 && !Number.isNaN(d.rate) && d.months > 0 && !d.sight);

        // Безбедносен филтер на клиентот во случај API да не ги почитува филтрите
        const wantMonths = parseInt($("term").value, 10);
        if (wantMonths) state.deposits = state.deposits.filter((d) => d.months === wantMonths);

        state.selectedId = null;
        render();
    } catch (err) {
        console.error(err);
        setStatus("Грешка при пребарување: " + err.message, "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "Пронајди понуди";
    }
}

/* ---------- Прикажување ---------- */

function offersWithCalc(inputs) {
    return state.deposits
        .map((d, i) => ({
            ...d,
            key: d.id ?? `${d.bank}-${i}`,
            calc: calculate({ amount: inputs.amount, months: d.months, ratePct: d.rate, taxPct: inputs.taxPct }),
            overLimit: d.maxAmount > 0 && inputs.amount > d.maxAmount,
        }))
        .sort((a, b) => b.calc.netInterest - a.calc.netInterest);
}

function td(text) {
    const el = document.createElement("td");
    el.textContent = text;
    return el;
}

function render() {
    const inputs = validate();
    if (!inputs) return;
    updateCurrencyName();

    const offers = offersWithCalc(inputs);
    const body = $("offersBody");
    body.innerHTML = "";

    if (!offers.length) {
        const tr = document.createElement("tr");
        const cell = td("Нема понуди за избраните параметри.");
        cell.colSpan = 4;
        cell.className = "empty";
        tr.appendChild(cell);
        body.appendChild(tr);
        clearResults();
        return;
    }

    if (!offers.some((o) => o.key === state.selectedId)) state.selectedId = offers[0].key;

    offers.forEach((o, i) => {
        const tr = document.createElement("tr");
        tr.dataset.key = o.key;
        if (o.key === state.selectedId) tr.classList.add("selected");

        const bankCell = td(o.bank);
        if (i === 0) {
            const badge = document.createElement("span");
            badge.className = "badge";
            badge.textContent = "Најдобра";
            bankCell.appendChild(badge);
        }
        if (o.overLimit) {
            const warn = document.createElement("span");
            warn.className = "badge warn";
            warn.textContent = "над лимит";
            bankCell.appendChild(warn);
        }
        tr.append(bankCell, td(`${fmt(o.rate)} %`), td(money(o.calc.netInterest)), td(money(o.calc.total)));
        tr.addEventListener("click", () => {
            state.selectedId = o.key;
            render();
        });
        body.appendChild(tr);
    });

    showSelected(offers.find((o) => o.key === state.selectedId), inputs);
}

function clearResults() {
    ["outTotal", "outPrincipal", "outInterest", "outTax", "outRate"].forEach((id) => ($(id).textContent = "—"));
    $("outProfit").textContent = "Нема понуди за избраните параметри";
    $("outMeta").textContent = "";
    $("offerDetail").textContent = "";
    $("scheduleBody").innerHTML = "";
    state.lastCalc = null;
}

function showSelected(o, inputs) {
    const c = o.calc;
    $("outTotal").textContent = money(c.total);
    $("outProfit").textContent = `+ ${money(c.netInterest)} нето заработка`;
    $("outMeta").textContent = `${o.bank} · ${monthsLabel(o.months)}`;
    $("outPrincipal").textContent = money(inputs.amount);
    $("outInterest").textContent = money(c.grossInterest);
    $("outTax").textContent = money(c.tax);
    $("outRate").textContent = `${fmt(o.rate)} %`;

    // Детали
    const detail = $("offerDetail");
    detail.innerHTML = "";
    const parts = [];
    if (o.rateType) parts.push(`Тип на стапка: ${o.rateType}`);
    if (o.maxAmount > 0) parts.push(`Максимален износ: ${money(o.maxAmount)}`);
    if (o.extra) parts.push(o.extra);
    detail.append(document.createTextNode(parts.join(" · ")));
    if (o.url) {
        if (parts.length) detail.append(document.createTextNode(" · "));
        const a = document.createElement("a");
        a.href = o.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = "Страница на банката";
        detail.append(a);
    }

    // Табела по месеци
    const body = $("scheduleBody");
    body.innerHTML = "";
    const frag = document.createDocumentFragment();
    c.rows.forEach((r) => {
        const tr = document.createElement("tr");
        tr.append(td(r.month), td(fmt(r.monthInterest)), td(fmt(r.accInterest)), td(fmt(r.balance)));
        frag.appendChild(tr);
    });
    body.appendChild(frag);

    state.lastCalc = { o, rows: c.rows };
}

/* ---------- Настани ---------- */

$("calcForm").addEventListener("submit", (e) => {
    e.preventDefault();
    search();
});

// Износ и данок се пресметуваат локално, без нов API повик
["amount", "tax"].forEach((id) => $(id).addEventListener("input", () => state.deposits.length && render()));

// Валута, рок и банка бараат нови податоци од API
["currency", "term", "bank"].forEach((id) =>
    $(id).addEventListener("change", () => {
        updateCurrencyName();
        search();
    })
);

$("themeToggle").addEventListener("click", () => {
    const root = document.documentElement;
    const dark = root.dataset.theme !== "dark";
    root.dataset.theme = dark ? "dark" : "light";
    $("themeToggle").textContent = dark ? "☀" : "☾";
});

$("csvBtn").addEventListener("click", () => {
    if (!state.lastCalc) return;
    const { o, rows } = state.lastCalc;
    const lines = [`Банка;${o.bank}`, `Стапка;${o.rate}`, "", "Месец;Камата во месецот;Натрупана камата;Состојба"];
    rows.forEach((r) =>
        lines.push([r.month, r.monthInterest.toFixed(2), r.accInterest.toFixed(2), r.balance.toFixed(2)].join(";"))
    );
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "plan-depozit.csv";
    a.click();
    URL.revokeObjectURL(a.href);
});

init();
