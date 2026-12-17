// Only parse explicit statements. Index margins, floors, coverage percentages
// and promotional dates are not interest rates or installment counts.
const yearWords = { една: 1, две: 2, три: 3, четири: 4, пет: 5, десет: 10 };
const period = /(?:првите|првата|по(?:сле)?|first|after|fixed for|фиксна(?: каматна стапка| камата)? (?:за|во)|период на примена на фиксна каматна стапка\s*[-:])\s*(\d{1,3}|една|две|три|четири|пет|десет)(?:-?та)?\s*(год|мес|м\.|year|month)/gu;
const parenthesized = /фиксна (?:камата|каматна стапка)\s*\((\d+)\s*(год|мес)/u;
const variable = /варијабил|променлив|variable|floating/;
const decimal = (text) => Number(text.replace(",", "."));

function fixedDuration(match) {
    const count = yearWords[match[1]] ?? Number(match[1]);
    return count * (/год|year/.test(match[2]) ? 12 : 1);
}

function readSchedule(text, rateType, nominal) {
    const periods = new Set([...text.matchAll(period)].map(fixedDuration));
    const inBrackets = text.match(parenthesized);
    if (inBrackets) periods.add(fixedDuration(inBrackets));

    const combined = /комбиниран|combined|mixed/.test(rateType);
    const fixed = /фиксна|fixed/.test(rateType);
    const variableOnly = variable.test(rateType);
    const initialMonths = periods.size === 1 ? [...periods][0] : null;
    const changes = combined || (initialMonths && !variableOnly);
    const fixedMonths = changes ? initialMonths : fixed ? Infinity : 0;

    // A percentage directly after the fixed term, or expressly called the
    // variable rate. Never turn "EURIBOR + 2.5%" into a 2.5% rate.
    const afterTerm = /(?:години|година|месеци|год\.|м\.|years?|months?)\s*[,;.]?\s*(?:односно|и|потоа|then|and|followed by)?\s*(\d{1,2}(?:[.,]\d{1,4})?)\s*%/gu;
    const laterRate = /(?:варијабилна|променлива|variable)(?: каматна)?(?: стапка| rate)?\s*[:\-]?\s*(\d{1,2}(?:[.,]\d{1,4})?)\s*%/gu;
    const beforeVariable = /(\d{1,2}(?:[.,]\d{1,4})?)\s*%\s*(?:променлива|варијабилна|variable)/gu;
    const rates = new Set();
    for (const pattern of [afterTerm, laterRate, beforeVariable]) {
        for (const match of text.matchAll(pattern)) {
            if (pattern === beforeVariable && /(?:[+\d.,]|минимум|мин\.|не пониска од|floor)\s*$/.test(text.slice(0, match.index))) continue;
            const tail = text.slice(match.index + match[0].length);
            if (/^\s*(?:\+|грант|учество|провизија|fee|commission|insurance)/.test(tail)) continue;
            rates.add(decimal(match[1]));
        }
    }
    const statedFixed = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*%\s*[-–]?\s*(?:фиксна|fixed)/gu)];
    const conflicting = statedFixed.length && Math.abs(decimal(statedFixed[0][1]) - nominal) > 0.005;
    const alternatives = /(?:или| or )[^.%]{0,55}\d+(?:[.,]\d+)?\s*%|од\s*\d+[.,]?\d*\s*%\s*до\s*\d|односно.+или/.test(text);
    const ambiguous = periods.size > 1 || rates.size > 1 || Boolean(conflicting) || alternatives ||
        (fixed && !initialMonths && /променлива|варијабилна|variable rate/.test(text)) ||
        (!fixed && !variableOnly && !combined && !initialMonths);

    return {
        fixedMonths,
        ambiguous,
        nextRate: changes && rates.size === 1 && !ambiguous ? [...rates][0] : null,
        nextFixed: Boolean(fixed && initialMonths && statedFixed.length === 2 && !variable.test(text)),
    };
}

const money = /(\d{1,3}(?:[. ]\d{3})+|\d+)(?:[,.](\d{1,2}))?\s*(мкд|денари|ден\.?|mkd|еур|eur|усд|usd)/gu;
const feeNames = /апликативен трошок|административен (?:трошок|надомест)|трошок за (?:апликација|проверка(?: во македонското кредитно биро)?)|надомест за (?:обработка|одобрување)|месечен надомест|(?:application|administrative|processing|monthly|upfront) fee/gu;

function readFees(text, currency) {
    let upfront = 0;
    let monthly = 0;
    let unclear = false;
    const entries = [];
    const names = [...text.matchAll(feeNames)];
    for (const match of names) {
        const tail = text.slice(match.index + match[0].length);
        if (/(?:без|нема|no|не се наплаќа)\s*$/.test(text.slice(0, match.index))) continue;
        const amount = tail.match(/^\s*(?:во висина од|од|of)?\s*[:\-]?\s*/)[0];
        entries.push({ start: match.index + match[0].length + amount.length, monthly: /месечен|monthly/.test(match[0]) });
    }
    for (const match of text.matchAll(money)) {
        const entry = entries.find((item) => item.start === match.index);
        const creditCheck = /^\s*за проверка во мкб/.test(text.slice(match.index + match[0].length));
        if (!entry && !creditCheck) continue;
        const code = /ден|мкд|mkd/.test(match[3]) ? "MKD" : /еур|eur/.test(match[3]) ? "EUR" : "USD";
        if (entry) entry.found = true;
        if (code !== currency || /(?:до|up to|from)\s*$/.test(text.slice(0, match.index))) {
            unclear = true;
            continue;
        }
        const value = Number(match[1].replace(/[. ]/g, "")) + Number("0." + (match[2] || "0"));
        if (entry?.monthly) monthly += value;
        else upfront += value;
    }
    const unpriced = text
        .replace(feeNames, "")
        .replace(/(?:без|нема|no|не се наплаќа)\s+(?:провизија|надомест|трошоци|трошок|такса|fees?|commission)/g, "");
    const otherFees = /провизиј|надомест|трошоци|трошок|такса|\bfees?\b|commission/.test(unpriced);
    return { upfront, monthly, unclear: unclear || otherFees || entries.some((item) => !item.found) };
}

export function parseConditions(loan) {
    const text = String(loan.additionalData ?? "").toLowerCase().replace(/\s+/g, " ").trim();
    // „Непроменлива“ means unchanged and contains the full word for variable.
    const rateText = text.replace(/непроменлива/g, "фиксна");
    const schedule = readSchedule(rateText, loan.interesetRateTypeDescription.toLowerCase(), loan.nominalInterestRate);
    const fees = readFees(text, loan.currency);
    const flags = [];
    const review = [];
    const remaining = text
        .replace(/(?:без|without|no)\s+(?:задолжително |ризико |животно |полиса за |life )*(?:осигурување|insurance)/g, "")
        .replace(/optional (?:life )?insurance/g, "");
    if (/обезбедување\s*[-:]?\s*(?:со )?депозит|обезбеден со (?:залог на )?(?:депозит|наменска сметка)|deposit[- ]backed|pledged deposit/.test(text)) review.push("deposit");
    if (/осигурувањ|полиса|insurance/.test(remaining)) review.push("insurance");
    else if (/со или без[^.,;]{0,32}осигурувањ|без задолжително осигурување|optional (?:life )?insurance/.test(text)) {
        flags.push("optionalInsurance");
    }
    if (/наменет за|целна група|работен стаж|работен однос|вработени (?:лица )?во|за купување|за инвестици|на зелена|зелен |автомобил|за корисници на|за користење медицински|дополнителни услови|годините на старост|only for|eligible only/.test(text)) review.push("eligibility");
    if (/(?:^| )примател(?:и)? на плата|примаат плата|со плата|salary (?:transfer|account)/.test(text)) flags.push("salary");
    if (/промо|promo/.test(text)) flags.push("promo");
    if (/предвремено|early repayment|prepayment/.test(text)) flags.push("early");
    if (/еурибор|euribor/.test(text)) flags.push("euribor");
    if (/нркс|референтна|базична/.test(text)) flags.push("index");
    if (/хипотек|залог|жирант|учество|mortgage|guarantor/.test(text)) flags.push("collateral");
    if (fees.unclear) review.push("feesUnknown");
    if (fees.upfront || fees.monthly) flags.push("fees");
    if (schedule.ambiguous) review.push("alternatives");
    const repaymentText = text.replace(/без грејс период|(?:no|without) grace period/g, "");
    const irregular = /еднократно доспевање|грејс период|interest.only|balloon|grace period/.test(repaymentText);
    if (irregular) review.push("irregular");
    const cap = text.match(/(?:кредитна способност|месечните обврски)[^%]{0,28}?(\d{1,2})\s*%\s*од месечн/);
    const expiry = text.match(/промо[^.]{0,48}до\s*(\d\d?)\.(\d\d?)\.(\d{4})/);
    const validUntil = expiry ? new Date(+expiry[3], +expiry[2] - 1, +expiry[1]) : null;
    return { ...schedule, fees, flags, review, irregular, incomeLimit: cap ? Number(cap[1]) : null, validUntil };
}
