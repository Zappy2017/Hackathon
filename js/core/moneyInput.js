// All currencies use Macedonian separators. Also accept US-formatted amounts on paste.
const macedonian = {
    group: ".",
    decimal: ",",
    pattern: /^(?:[1-9]\d{0,2}(?:\.\d{3})+|\d*)(?:,\d{0,2})?$/,
};
const american = {
    group: ",",
    decimal: ".",
    pattern: /^(?:[1-9]\d{0,2}(?:,\d{3})+|\d*)(?:\.\d{0,2})?$/,
};
const { group, decimal } = macedonian;

export function moneyValue(text, pasted = false) {
    if (pasted) text = text.trim().replace(/\s(?=\d{3}(?:\D|$))/g, "");
    if (!text) return { text: "", value: 0 };
    let source = macedonian;
    if (!macedonian.pattern.test(text)) {
        if (!pasted || !american.pattern.test(text)) return null;
        source = american;
    }

    const parts = text.replaceAll(source.group, "").split(source.decimal);
    parts[0] ||= "0";
    const whole = Number(parts[0]);
    if (!Number.isSafeInteger(whole)) return null;
    const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, group);
    // Keep the decimal separator and trailing zeros while the user finishes typing.
    const fraction = parts.length === 2 ? decimal + parts[1] : "";
    return { text: grouped + fraction, value: Number(parts.join(".")) };
}

function editedValue(field, event) {
    const { inputType, data } = event;
    if (!inputType?.startsWith("delete") && !(inputType === "insertText" && data?.length === 1)) {
        return moneyValue(field.value, true);
    }
    let text = field.value;
    if (data === group) {
        // Some numeric keyboards always send a period for the decimal key.
        const index = field.selectionStart - 1;
        text = text.slice(0, index) + decimal + text.slice(index + 1);
    }
    // Existing group marks may be one digit out of place after an edit.
    return moneyValue(text.replaceAll(group, ""));
}

export function bindMoneyInputs(amount, range, invalidMessage, extraFields = []) {
    const fields = [amount, ...extraFields];
    const values = new Map();

    function sync(field, event) {
        const parsed = event ? editedValue(field, event) : moneyValue(field.value);
        const valid = parsed && (!parsed.text || parsed.value >= Number(field.dataset.min));
        field.setCustomValidity(valid ? "" : invalidMessage());
        values.set(field, parsed?.value ?? NaN);
        if (!parsed) return;

        if (field.value !== parsed.text) {
            // Keep the same number of editable characters to the right of the caret.
            let right = field.value.slice(field.selectionStart).replaceAll(group, "").length;
            let caret = parsed.text.length;
            while (right && caret) {
                if (parsed.text[--caret] !== group) right--;
            }
            field.value = parsed.text;
            field.setSelectionRange(caret, caret);
        }
        if (field === amount && valid && parsed.text) {
            if (parsed.value > Number(range.max)) range.max = parsed.value;
            range.value = parsed.value;
        }
    }

    for (const field of fields) {
        field.addEventListener("beforeinput", (event) => {
            const pos = field.selectionStart;
            if (pos !== field.selectionEnd) return;
            // Delete a digit across a separator instead of immediately reinserting the separator.
            if (event.inputType === "deleteContentBackward" && field.value[pos - 1] === group) {
                field.setSelectionRange(Math.max(0, pos - 2), pos);
            } else if (event.inputType === "deleteContentForward" && field.value[pos] === group) {
                field.setSelectionRange(pos, pos + 2);
            }
        });
        field.addEventListener("input", (event) => sync(field, event));
    }
    range.addEventListener("input", () => {
        amount.value = range.value;
        sync(amount);
    });
    const refresh = () => fields.forEach((field) => sync(field));
    refresh();
    return { refresh, value: (field) => values.get(field) };
}
