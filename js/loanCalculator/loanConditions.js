import { readSchedule } from "../core/rateSchedule.js";

const money =
    /(\d{1,3}(?:[. ]\d{3})+|\d+)(?:[,.](\d{1,2}))?\s*(мкд|денари|ден\.?|mkd|еур|eur|усд|usd)/gu;
const feeNames =
    /апликативен трошок|административен (?:трошок|надомест)|трошок за (?:апликација|проверка(?: во македонското кредитно биро)?)|надомест за (?:обработка|одобрување)|месечен надомест|(?:application|administrative|processing|monthly|upfront) fee/gu;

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
        entries.push({
            start: match.index + match[0].length + amount.length,
            monthly: /месечен|monthly/.test(match[0]),
        });
    }
    for (const match of text.matchAll(money)) {
        const entry = entries.find((item) => item.start === match.index);
        const creditCheck = /^\s*за проверка во мкб/.test(
            text.slice(match.index + match[0].length)
        );
        if (!entry && !creditCheck) continue;
        const code = /ден|мкд|mkd/.test(match[3])
            ? "MKD"
            : /еур|eur/.test(match[3])
              ? "EUR"
              : "USD";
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
        .replace(
            /(?:без|нема|no|не се наплаќа)\s+(?:провизија|надомест|трошоци|трошок|такса|fees?|commission)/g,
            ""
        );
    const otherFees = /провизиј|надомест|трошоци|трошок|такса|\bfees?\b|commission/.test(unpriced);
    return {
        upfront,
        monthly,
        unclear: unclear || otherFees || entries.some((item) => !item.found),
    };
}

export function parseConditions(loan) {
    const text = String(loan.additionalData ?? "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
    const schedule = readSchedule(
        text,
        loan.interesetRateTypeDescription,
        loan.nominalInterestRate
    );
    const fees = readFees(text, loan.currency);
    const flags = [];
    const review = [];
    const remaining = text
        .replace(
            /(?:без|without|no)\s+(?:задолжително |ризико |животно |полиса за |life )*(?:осигурување|insurance)/g,
            ""
        )
        .replace(/optional (?:life )?insurance/g, "");
    if (
        /обезбедување\s*[-:]?\s*(?:со )?депозит|обезбеден со (?:залог на )?(?:депозит|наменска сметка)|deposit[- ]backed|pledged deposit/.test(
            text
        )
    )
        review.push("deposit");
    if (/осигурувањ|полиса|insurance/.test(remaining)) review.push("insurance");
    else if (
        /со или без[^.,;]{0,32}осигурувањ|без задолжително осигурување|optional (?:life )?insurance/.test(
            text
        )
    ) {
        flags.push("optionalInsurance");
    }
    if (
        /наменет за|целна група|работен стаж|работен однос|вработени (?:лица )?во|за купување|за инвестици|на зелена|зелен |автомобил|за корисници на|за користење медицински|дополнителни услови|годините на старост|only for|eligible only/.test(
            text
        )
    )
        review.push("eligibility");
    if (
        /(?:^| )примател(?:и)? на плата|примаат плата|со плата|salary (?:transfer|account)/.test(
            text
        )
    )
        flags.push("salary");
    if (/промо|promo/.test(text)) flags.push("promo");
    if (/предвремено|early repayment|prepayment/.test(text)) flags.push("early");
    if (/еурибор|euribor/.test(text)) flags.push("euribor");
    if (/нркс|референтна|базична/.test(text)) flags.push("index");
    if (/хипотек|залог|жирант|учество|mortgage|guarantor/.test(text)) flags.push("collateral");
    if (fees.unclear) review.push("feesUnknown");
    if (fees.upfront || fees.monthly) flags.push("fees");
    if (schedule.ambiguous) review.push("alternatives");
    const repaymentText = text.replace(/без грејс период|(?:no|without) grace period/g, "");
    const irregular = /еднократно доспевање|грејс период|interest.only|balloon|grace period/.test(
        repaymentText
    );
    if (irregular) review.push("irregular");
    const cap = text.match(
        /(?:кредитна способност|месечните обврски)[^%]{0,28}?(\d{1,2})\s*%\s*од месечн/
    );
    const expiry = text.match(/промо[^.]{0,48}до\s*(\d\d?)\.(\d\d?)\.(\d{4})/);
    const validUntil = expiry ? new Date(+expiry[3], +expiry[2] - 1, +expiry[1]) : null;
    return {
        ...schedule,
        fees,
        flags,
        review,
        irregular,
        incomeLimit: cap ? Number(cap[1]) : null,
        validUntil,
    };
}
