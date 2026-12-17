const locales = {
    mk: { locale: "mk-MK", label: "МК", name: "Македонски" },
    en: { locale: "en-US", label: "EN", name: "English" },
    sq: { locale: "sq-MK", label: "SQ", name: "Shqip" },
};
const defaultLanguage = "mk";
const storageKey = "language";

async function loadMessages(language) {
    try {
        const url = new URL(`../locales/${language}.json`, import.meta.url);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error(`Could not load translations for ${language}`, error);
        return null;
    }
}

// Load the dictionaries once so the language can change without a page reload.
const messages = Object.fromEntries(
    await Promise.all(Object.keys(locales).map(async (code) => [code, await loadMessages(code)]))
);

export const availableLanguages = Object.keys(locales)
    .filter((code) => messages[code])
    .map((code) => ({ code, ...locales[code] }));

function preferredLanguage() {
    try {
        const saved = localStorage.getItem(storageKey);
        if (Object.hasOwn(locales, saved)) return saved;
    } catch {
        // The switcher also works when browser storage is disabled.
    }
    return defaultLanguage;
}

export let language = preferredLanguage();
if (!messages[language]) {
    language = messages.en ? "en" : (availableLanguages[0]?.code ?? defaultLanguage);
}
document.documentElement.lang = language;

export function getLocale() {
    return locales[language].locale;
}

function lookup(key, lang = language) {
    return messages[lang]?.[key] ?? messages.en?.[key] ?? messages.mk?.[key];
}

export function t(key, values = {}) {
    const message = lookup(key) ?? key;
    return message.replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
}

// The API sends category descriptions in Macedonian in every language.
// Keep the original values for filtering and matching bank records.
const categories = new Map(
    Object.entries(messages.mk ?? {})
        .filter(([key]) => key.startsWith("category."))
        .map(([key, value]) => [value.toLowerCase(), key])
);

export function categoryLabel(value, lang = language) {
    const key = categories.get(String(value).trim().toLowerCase());
    return lookup(key, lang) ?? value;
}

export function translatePage(root = document) {
    root.querySelectorAll("[data-i18n]").forEach((element) => {
        const key = element.dataset.i18n;
        const message = lookup(key);
        if (!message) return;
        element.textContent = message + (element.tagName === "TITLE" ? " | Sporedi+" : "");
    });
    for (const attribute of ["placeholder", "aria-label"]) {
        const key = "data-i18n-" + attribute;
        root.querySelectorAll(`[${key}]`).forEach((element) => {
            const message = lookup(element.getAttribute(key));
            if (message) element.setAttribute(attribute, message);
        });
    }
}

export function onLanguageChange(render) {
    document.addEventListener("i18n:change", render);
}

export function setLanguage(next, persist = true) {
    if (!Object.hasOwn(locales, next) || !messages[next] || next === language) return;

    language = next;
    document.documentElement.lang = next;
    if (persist) {
        try {
            localStorage.setItem(storageKey, next);
        } catch {
            // Keep the in-memory preference for this page.
        }
    }
    translatePage();
    document.dispatchEvent(new Event("i18n:change"));
}

window.addEventListener("storage", (event) => {
    if (event.key === storageKey || event.key === null) setLanguage(preferredLanguage(), false);
});
window.addEventListener("pageshow", (event) => {
    if (event.persisted) setLanguage(preferredLanguage(), false);
});
