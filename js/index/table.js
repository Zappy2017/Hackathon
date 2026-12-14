const table = document.querySelector(".currency-table");
const tableBody = table ? table.querySelector("tbody") : null;
const searchInput = document.querySelector("#currency-search");
const results = document.querySelector("#currency-results");

if (table && tableBody && searchInput && results) {
  const sortButtons = table.querySelectorAll(".currency-sort");
  const rows = Array.from(tableBody.rows);
  let sortedColumn = -1;
  let sortDirection = 1;

  function filterRows() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    let visibleCount = 0;

    rows.forEach((row) => {
      const matches = Array.from(row.cells)
        .slice(1, 4)
        .some((cell) => cell.textContent.toLocaleLowerCase().includes(query));
      row.hidden = !matches;
      if (matches) visibleCount += 1;
    });

    results.textContent = visibleCount === 0
      ? "No currencies match your search."
      : `${visibleCount} ${visibleCount === 1 ? "currency" : "currencies"} shown.`;
  }

  function sortRows(columnIndex) {
    sortDirection = sortedColumn === columnIndex ? sortDirection * -1 : 1;
    sortedColumn = columnIndex;

    const isNumericColumn = columnIndex === 0 || columnIndex === 4;
    const sortedRows = [...tableBody.rows].sort((first, second) => {
      const firstValue = first.cells[columnIndex].textContent.trim();
      const secondValue = second.cells[columnIndex].textContent.trim();
      const comparison = isNumericColumn
        ? Number(firstValue) - Number(secondValue)
        : firstValue.localeCompare(secondValue);

      return comparison * sortDirection;
    });

    sortedRows.forEach((row) => tableBody.appendChild(row));

    table.querySelectorAll("th[aria-sort]").forEach((header) => {
      header.setAttribute("aria-sort", "none");
    });
    sortButtons[columnIndex].closest("th").setAttribute(
      "aria-sort",
      sortDirection === 1 ? "ascending" : "descending",
    );
  }

  searchInput.addEventListener("input", filterRows);
  sortButtons.forEach((button) => {
    button.addEventListener("click", () => {
      sortRows(Number(button.dataset.sort));
    });
  });

  filterRows();
}