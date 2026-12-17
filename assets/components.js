import {
    availableLanguages,
    language,
    onLanguageChange,
    setLanguage,
    translatePage,
} from "../js/core/i18n.js";

const components = {
    navbar: `
    <nav class="navbar">
        <div class="nav-top">
            <a href="index.html" class="nav-logo" data-i18n-aria-label="nav.home" aria-label="Home">
                <span class="nav-logo-text">Sporedi<span class="nav-plus">+</span></span>
            </a>

            <!-- Desktop theme switch -->
            <div class="theme-switch desktop-theme-switch" role="group" aria-label="Theme">
                <button type="button" data-theme-choice="light" aria-pressed="false">
                    <i class="fa-solid fa-sun"></i>
                    <span data-i18n="nav.light">Light</span>
                </button>
                <button type="button" data-theme-choice="dark" aria-pressed="false">
                    <i class="fa-solid fa-moon"></i>
                    <span data-i18n="nav.dark">Dark</span>
                </button>
            </div>

            <div class="language-switch-wrapper">
                <button type="button" class="language-menu-toggle"
                        aria-label="Open settings"
                        aria-expanded="false">
                    <i class="fa-solid fa-ellipsis-vertical"></i>
                </button>

                <div class="navbar-popup">
                    <div class="popup-header" data-i18n="nav.settings">Settings</div>
                    
                    <div class="popup-section">
                        <span class="popup-section-title" data-i18n="nav.language">Language</span>

                        <div class="language-switch" role="group"
                            data-i18n-aria-label="nav.language" aria-label="Language">
                            ${availableLanguages
                                .map(
                                    ({ code, name, label }) => `
                                <button type="button" data-lang="${code}" lang="${code}"
                                        aria-label="${name}" title="${name}">${label}</button>
                            `
                                )
                                .join("")}
                        </div>
                    </div>

                    <!-- Mobile theme switch -->
                    <div class="popup-section popup-theme-section">
                        <span class="popup-section-title" data-i18n="nav.theme">Theme</span>

                        <div class="theme-switch" role="group" aria-label="Theme">
                            <button type="button" data-theme-choice="light" aria-pressed="false">
                                <i class="fa-solid fa-sun"></i>
                                <span data-i18n="nav.light">Light</span>
                            </button>
                            <button type="button" data-theme-choice="dark" aria-pressed="false">
                                <i class="fa-solid fa-moon"></i>
                                <span data-i18n="nav.dark">Dark</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="link-container">
            <a href="index.html"><i class="fa-solid fa-bank"></i><span data-i18n="nav.banks">Banks</span></a>
            <a href="comparison.html"><i class="fa-solid fa-code-compare"></i><span data-i18n="nav.compare">Compare</span></a>
            <a href="calculators.html"><i class="fa-solid fa-calculator"></i><span data-i18n="nav.calculators">Calculators</span></a>
        </div>
    </nav>
`,

    footer: `
        <footer class="site-footer">
            <div class="footer-content">
                <a href="index.html" class="footer-logo">
                    <span>Sporedi<span class="footer-plus">+</span></span>
                </a>

                <p data-i18n="footer.tagline">Compare banking products. Make informed decisions.</p>

                <div class="footer-links">
                    <a href="index.html" data-i18n="nav.banks">Banks</a>
                    <a href="comparison.html" data-i18n="nav.compare">Compare</a>
                    <a href="calculators.html" data-i18n="nav.calculators">Calculators</a>
                </div>
            </div>

            <div class="footer-bottom">
                &copy; ${new Date().getFullYear()} Sporedi+. <span data-i18n="footer.rights">All rights reserved.</span>
            </div>
        </footer>
    `,
};

document.querySelectorAll("[data-component]").forEach((element) => {
    const name = element.dataset.component;

    if (components[name]) {
        element.innerHTML = components[name];
    }
});

const languageButtons = document.querySelectorAll(".language-switch button");
const languageToggle = document.querySelector(".language-menu-toggle");
const navbarPopup = document.querySelector(".navbar-popup");

// Language popup
languageToggle.addEventListener("click", () => {
    const isOpen = navbarPopup.classList.toggle("open");
    languageToggle.setAttribute("aria-expanded", isOpen);
});

document.addEventListener("click", (event) => {
    if (!event.target.closest(".language-switch-wrapper")) {
        navbarPopup.classList.remove("open");
        languageToggle.setAttribute("aria-expanded", "false");
    }
});

// Language switching
function updateLanguageButtons() {
    languageButtons.forEach((button) => {
        button.setAttribute("aria-pressed", button.dataset.lang === language);
    });
}

languageButtons.forEach((button) => {
    button.addEventListener("click", () => setLanguage(button.dataset.lang));
});

// Theme switching
const themeButtons = document.querySelectorAll("[data-theme-choice]");
const themeStorageKey = "theme";

function getPreferredTheme() {
    try {
        const savedTheme = localStorage.getItem(themeStorageKey);

        if (savedTheme === "light" || savedTheme === "dark") {
            return savedTheme;
        }
    } catch {
        // Use system preference if storage is unavailable.
    }

    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function setTheme(theme, persist = true) {
    if (theme !== "light" && theme !== "dark") return;

    document.documentElement.dataset.theme = theme;

    themeButtons.forEach((button) => {
        button.setAttribute("aria-pressed", button.dataset.themeChoice === theme);
    });

    if (persist) {
        try {
            localStorage.setItem(themeStorageKey, theme);
        } catch {
            // Keep the selected theme for this page.
        }
    }
}

themeButtons.forEach((button) => {
    button.addEventListener("click", () => {
        setTheme(button.dataset.themeChoice);
    });
});

setTheme(getPreferredTheme(), false);

// Update language buttons when language changes
translatePage();
updateLanguageButtons();
onLanguageChange(updateLanguageButtons);

const currentPage = window.location.pathname.split("/").pop() || "index.html";
const activePage = currentPage === "inspect.html" ? "index.html" : currentPage;

document.querySelectorAll(".link-container a").forEach((link) => {
    if (link.getAttribute("href") === activePage) {
        link.classList.add("active");
    }
});
