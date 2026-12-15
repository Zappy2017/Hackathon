"use strict";

const components = {
    navbar: `
        <nav class="navbar">
            <div class="nav-top">
                <a href="index.html" class="nav-logo" aria-label="Home">
                    <!-- Replace with your logo file -->
                    <img src="assets/icons/logo.png" alt="" class="nav-logo-img" width="32" height="32">
                    <span class="nav-logo-text">Спореди+</span>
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
        <footer class="bg-dark text-white mt-5 py-4">
          <div class="container">
            <div class="row align-items-center">
              <div class="col-md-6 text-center text-md-left mb-3 mb-md-0">
                <h5 class="font-weight-bold mb-1">
                  <i class="fa-solid fa-earth-europe mr-2"></i>
                  TravelPlanner
                </h5>
                <p class="text-muted mb-0">
                  Discover new places. Create unforgettable memories.
                </p>
              </div>

              <div class="col-md-6 text-center text-md-right">
                <a href="index.html" class="text-white mx-2">Home</a>
                <a href="index.html" class="text-white mx-2">Destinations</a>
                <a href="page.html" class="text-white mx-2">About</a>
              </div>
            </div>

            <hr class="border-secondary my-3">

            <div class="text-center text-muted small">
              &copy; ${new Date().getFullYear()} TravelPlanner. All rights reserved.
            </div>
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
