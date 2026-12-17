// Run with node --experimental-vm-modules tests/calculatorImports.mjs
// Link the page modules without running browser code or calling the bank API.
// Engine tests alone won't catch a missing export that prevents page startup.
import { readFileSync } from "node:fs";
import { SourceTextModule } from "node:vm";

const modules = new Map();
function loadModule(specifier, parent) {
    const url = new URL(specifier, parent.identifier);
    if (!modules.has(url.href)) {
        const source = readFileSync(url, "utf8");
        modules.set(url.href, new SourceTextModule(source, { identifier: url.href }));
    }
    return modules.get(url.href);
}

for (const page of ["depositCalculator", "loanCalculator"]) {
    const entry = loadModule(`../js/${page}/${page}.js`, { identifier: import.meta.url });
    await entry.link(loadModule);
}
