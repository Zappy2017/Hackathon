"use-strict";

let products = [
    { name: "Laptop", category: "Electronics", price: 800 },
    { name: "Phone", category: "Electronics", price: 500 },
    { name: "Headphones", category: "Electronics", price: 80 },
    { name: "T-Shirt", category: "Clothing", price: 20 },
    { name: "Jeans", category: "Clothing", price: 45 },
    { name: "Jacket", category: "Clothing", price: 100 },
    { name: "Bread", category: "Food", price: 2 },
    { name: "Milk", category: "Food", price: 3 },
    { name: "Cheese", category: "Food", price: 8 },
];

let ascending = true;

function displayProducts(data) {
    let table = document.getElementById("productTable");

    table.innerHTML = "";

    data.forEach((product) => {
        let row = document.createElement("tr");

        row.innerHTML = `
            <td>${product.name}</td>
            <td>${product.category}</td>
            <td>${product.price} €</td>
        `;

        table.appendChild(row);
    });
}

function sortPrice() {
    products.sort((a, b) => {
        return ascending ? a.price - b.price : b.price - a.price;
    });

    displayProducts(products);

    document.getElementById("sortButton").textContent = ascending ? "↓" : "↑";

    ascending = !ascending;
}

function filterCategory(category) {
    let filteredProducts = products.filter((product) => {
        return category === "" || product.category === category;
    });

    displayProducts(filteredProducts);
}

displayProducts(products);

document.getElementById("sortButton").addEventListener("click", sortPrice);
