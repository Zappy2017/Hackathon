# Sporedi+

Sporedi+ is a responsive, multilingual web application for comparing banking products in North Macedonia. It uses the public National Bank of the Republic of North Macedonia (NBRM) API to browse banks and calculate and compare loans and deposits.

The project is written with plain HTML, CSS, and JavaScript. It does not require a build step or third-party runtime dependencies.

## Features

- Browse active banks and open a bank-specific product page
- Search, filter, and compare loan offers
- Search, filter, and compare deposit offers
- Calculate loan repayments, fees, and interest costs
- Calculate deposit growth, interest, and tax withholding
- Compare selected products side by side
- View available currencies, rate types, loan types, and repayment periods
- Switch between Macedonian, English, and Albanian
- Switch between light and dark themes
- Responsive desktop and mobile layouts

## Pages

| Page                     | Purpose                                            |
| ------------------------ | -------------------------------------------------- |
| `index.html`             | Bank directory and search                          |
| `inspect.html`           | Bank details, loans, deposits, and product filters |
| `search.html`            | Loan product search and sorting                    |
| `comparison.html`        | Side-by-side product comparison                    |
| `calculators.html`       | Calculator landing page                            |
| `loanCalculator.html`    | Loan payment and affordability calculator          |
| `depositCalculator.html` | Deposit growth calculator                          |

## Running locally

The application uses JavaScript modules, so serve it through an HTTP server rather than opening HTML files directly.

### Windows PowerShell

From the project directory:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000` in a browser.

You can also use any static server, for example:

```powershell
npx serve .
```

## Tests

The test files are standalone Node.js assertions and use no external test framework.

Run all engine tests:

```powershell
node --experimental-default-type=module tests\moneyInput.test.js
node --experimental-default-type=module tests\depositCalculator.test.js
node --experimental-default-type=module tests\loanCalculator.test.js
node --experimental-vm-modules tests\calculatorImports.js
```

## Data source

Bank and financial-product data is fetched from:

`https://sporedi.nbrm.mk/to/api/public/`

The API client is implemented in [`js/api.js`](js/api.js). The site requires network access to retrieve live data. Calculations shown in the calculators are estimates and may differ from the final terms offered by a bank.

## Project structure

- `*.html` - application pages
- `assets/` - shared components and visual assets
- `css/` - page and component styles
- `js/api.js` - public NBRM API client
- `js/core/` - shared formatting, currency, theme, comparison, and internationalization utilities
- `js/depositCalculator/` - deposit calculation and result logic
- `js/loanCalculator/` - loan calculation and result logic
- `js/comparison/` - comparison page implementation
- `js/locales/` - Macedonian, English, and Albanian translations
- `tests/` - standalone JavaScript tests

## Browser support

Use a current browser with support for ES modules, CSS custom properties, `Intl`, and local storage.

## License

See [LICENSE](LICENSE). The source code is provided for viewing and educational purposes only; no use, modification, distribution, or commercial exploitation is granted without prior written permission from the copyright holder.
