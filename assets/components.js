"use strict";

const components = {
    navbar: `
        <nav class="navbar">
            <div class="nav-top">
                <a href="index.html" class="nav-logo" aria-label="Home">
                    <!-- Replace with your logo file -->
                    <img src="assets/icons/logo.png" alt="" class="nav-logo-img" width="32" height="32">
                    <span class="nav-logo-text">Sporedi+</span>
                </a>

                <form class="nav-search" role="search" action="search.html" method="get">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="search" name="q" placeholder="Search banks..." aria-label="Search" autocomplete="off">
                </form>
            </div>

            <div class="link-container">
                <a href="index.html"><i class="fa-solid fa-bank"></i><span>Banks</span></a>
                <a href="comparison.html"><i class="fa-solid fa-code-compare"></i><span>Compare</span></a>
                <a href="calculators.html"><i class="fa-solid fa-calculator"></i><span>Calculators</span></a>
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

                <p>Compare banking products. Make informed decisions.</p>

                <div class="footer-links">
                    <a href="index.html">Banks</a>
                    <a href="comparison.html">Compare</a>
                    <a href="calculators.html">Calculators</a>
                </div>
            </div>

            <div class="footer-bottom">
                &copy; ${new Date().getFullYear()} Sporedi+. All rights reserved.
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

const currentPage = window.location.pathname.split("/").pop();

document.querySelectorAll(".link-container a").forEach((link) => {
    if (link.getAttribute("href") === currentPage) {
        link.classList.add("active");
    }
});
