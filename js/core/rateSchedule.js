// Only parse explicit statements. Index margins, floors, coverage percentages
// and promotional dates are not interest rates or installment counts.
const yearWords = { една: 1, две: 2, три: 3, четири: 4, пет: 5, десет: 10 };
const period =
    /(?:првите|првата|по(?:сле)?|first|after|fixed for|фиксна(?: каматна стапка| камата)? (?:за|во)|период на примена на фиксна каматна стапка\s*[-:])\s*(\d{1,3}|една|две|три|четири|пет|десет)(?:-?та)?\s*(години|година|год\.?|месеци|месец|мес\.?|м\.|years?|months?)/gu;
const parenthesized = /фиксна (?:камата|каматна стапка)\s*\((\d+)\s*(год|мес)/u;
const variable = /варијабил|променлив|variable|floating/;
const decimal = (text) => Number(text.replace(",", "."));

function fixedDuration(match) {
    const count = yearWords[match[1]] ?? Number(match[1]);
    return count * (/год|year/.test(match[2]) ? 12 : 1);
}

export function readSchedule(description, type, nominal) {
    const text = description
        .toLowerCase()
        .replace(/\s+/g, " ")
        .replace(/непроменлива/g, "фиксна")
        .replace(/првата (година|месец)/g, "првата 1 $1")
        .replace(/first (year|month)\b/g, "first 1 $1");
    const rateType = type.toLowerCase();
    const terms = [...text.matchAll(period)];
    const periods = new Set(terms.map(fixedDuration));
    const inBrackets = text.match(parenthesized);
    if (inBrackets) periods.add(fixedDuration(inBrackets));

    const combined = /комбиниран|combined|mixed/.test(rateType);
    const fixed = /фиксна|fixed/.test(rateType);
    const variableOnly = variable.test(rateType);
    const initialMonths = periods.size === 1 ? [...periods][0] : null;

    // A percentage directly after the fixed term, or expressly called the
    // variable rate. Never turn "EURIBOR + 2.5%" into a 2.5% rate.
    const afterTerm =
        /^[\s,;.*–-]*(?:односно|и|потоа|then|and|followed by)?\s*(\d{1,2}(?:[.,]\d{1,4})?)\s*%/u;
    const laterRate =
        /(?:варијабилна|променлива|variable)(?: каматна)?(?: стапка| rate)?\s*[:\-]?\s*(?:од |of )?(\d{1,2}(?:[.,]\d{1,4})?)\s*%/gu;
    const beforeVariable = /(\d{1,2}(?:[.,]\d{1,4})?)\s*%\s*(?:променлива|варијабилна|variable)/gu;
    const rates = new Set();
    function addRate(match, tail) {
        if (
            /^\s*(?:\+|грант|учество|провизија|надомест|осигурување|fee|commission|insurance|minimum|floor)/.test(
                tail
            )
        )
            return;
        rates.add(decimal(match[1]));
    }
    let laterFixed = false;
    for (const term of terms) {
        const rest = text.slice(term.index + term[0].length);
        const match = rest.match(afterTerm);
        if (match) {
            const tail = rest.slice(match[0].length);
            addRate(match, tail);
            if (/^\s*[-–]?\s*(?:фиксна|fixed)/.test(tail)) laterFixed = true;
        }
    }
    for (const pattern of [laterRate, beforeVariable]) {
        for (const match of text.matchAll(pattern)) {
            if (
                pattern === beforeVariable &&
                /(?:[+\d.,]|минимум|мин\.|не пониск[ао] од|најмалку|minimum|floor|at least)\s*$/.test(
                    text.slice(0, match.index)
                )
            )
                continue;
            addRate(match, text.slice(match.index + match[0].length));
        }
    }
    // Only an explicit increase in percentage points is relative to the initial rate.
    const increase =
        /(?:се зголемува за|расте за|increases? by|rises? by)\s*(\d{1,2}(?:[.,]\d{1,4})?)\s*(?:процентни поени|процентен поен|п\.?\s*п\.?|percentage points?)/gu;
    if (
        initialMonths &&
        !/(?:еурибор|euribor|нркс|index|референт|маржа|margin|bonus|бонус|доколку|казнена|penalty)/.test(
            text
        )
    ) {
        for (const match of text.matchAll(increase)) {
            rates.add(Number((nominal + decimal(match[1])).toFixed(4)));
        }
    }
    const statedFixed = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*%\s*[-–]?\s*(?:фиксна|fixed)/gu)];
    const conflicting =
        statedFixed.length > Number(laterFixed) &&
        Math.abs(decimal(statedFixed[0][1]) - nominal) > 0.005;
    const alternatives =
        /(?:или| or )[^.%]{0,55}\d+(?:[.,]\d+)?\s*%|од\s*\d+[.,]?\d*\s*%\s*до\s*\d|односно.+или/.test(
            text
        );
    const changes = combined || (initialMonths && (rates.size > 0 || /фиксна|fixed/.test(text)));
    const fixedMonths = changes ? initialMonths : fixed ? Infinity : 0;
    const ambiguous =
        periods.size > 1 ||
        rates.size > 1 ||
        statedFixed.length > (laterFixed ? 2 : 1) ||
        conflicting ||
        alternatives ||
        (fixed && !initialMonths && /променлива|варијабилна|variable rate/.test(text)) ||
        (!fixed && !variableOnly && !combined && !initialMonths);

    return {
        fixedMonths,
        ambiguous,
        nextRate: changes && rates.size === 1 && !ambiguous ? [...rates][0] : null,
        nextFixed: Boolean(
            initialMonths &&
            rates.size === 1 &&
            !ambiguous &&
            !variable.test(text) &&
            (fixed || laterFixed)
        ),
    };
}
