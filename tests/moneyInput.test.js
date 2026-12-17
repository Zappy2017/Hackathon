// Run with node tests/moneyInput.test.js
import { moneyValue } from "../js/core/moneyInput.js";

function check(input, display, amount, pasted = false) {
    const result = moneyValue(input, pasted);
    if (result?.text !== display || result?.value !== amount) {
        throw new Error('Unexpected amount for "' + input + '": ' + JSON.stringify(result));
    }
}

check("", "", 0);
check("1000000", "1.000.000", 1000000);
check("1.000.000", "1.000.000", 1000000);
check("1234,", "1.234,", 1234);
check("1234,50", "1.234,50", 1234.5);
check(",05", "0,05", 0.05);
check("0001234567,80", "1.234.567,80", 1234567.8);
check("1,234,567.80", "1.234.567,80", 1234567.8, true);
check("12,345.67", "12.345,67", 12345.67, true);
check("12.345,67", "12.345,67", 12345.67, true);
check("1.234", "1.234", 1234);
check("1,234", "1.234", 1234, true);
check("1\u202f234\u202f567,80", "1.234.567,80", 1234567.8, true);
check("1234.50", "1.234,50", 1234.5, true);

for (const invalid of ["-100", "1e10", "1.2.34", "12a", "1,2345", "12 34", "9007199254740992"]) {
    if (moneyValue(invalid, true) !== null) throw new Error("Invalid amount accepted: " + invalid);
}
if (moneyValue("1,234")) {
    throw new Error("Typing a third decimal digit must not silently multiply the amount by 1,000");
}
