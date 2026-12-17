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
                    <!-- Replace with your logo file -->
                    <img src="assets/icons/logo.png" alt="" class="nav-logo-img" width="32" height="32">
                    <span class="nav-logo-text">Sporedi+</span>
                </a>

                <form class="nav-search" role="search" action="search.html" method="get">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="search" name="q" autocomplete="off"
                        data-i18n-placeholder="search.placeholder" placeholder="Search banks..."
                        data-i18n-aria-label="nav.search" aria-label="Search banks">
                </form>

                <div class="language-switch" role="group" data-i18n-aria-label="nav.language" aria-label="Language">
                    ${availableLanguages.map(({ code, name, label }) => `
                        <button type="button" data-lang="${code}" lang="${code}"
                                aria-label="${name}" title="${name}">${label}</button>
                    `).join("")}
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
                    <img src="assets/icons/logo.png" alt="" width="28" height="28">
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

function updateLanguageButtons() {
    languageButtons.forEach((button) => {
        button.setAttribute("aria-pressed", button.dataset.lang === language);
    });
}

languageButtons.forEach((button) => {
    button.addEventListener("click", () => setLanguage(button.dataset.lang));
});

translatePage();
updateLanguageButtons();
onLanguageChange(updateLanguageButtons);

const currentPage = window.location.pathname.split("/").pop() || "index.html";

document.querySelectorAll(".link-container a").forEach((link) => {
    if (link.getAttribute("href") === currentPage) {
        link.classList.add("active");
    }
});
