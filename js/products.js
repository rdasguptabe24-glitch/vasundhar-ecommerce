const params = new URLSearchParams(location.search);
function readWishlist() {
  try {
    const ids = JSON.parse(localStorage.getItem("wishlist") || "[]");
    if (Array.isArray(ids)) return new Set(ids);
  } catch {
    // A damaged local wishlist should never prevent the catalog from loading.
  }
  return new Set();
}
const saved = readWishlist();
const grid = document.querySelector(
  "#productContainer, #featuredProducts, #relatedProductsGrid",
);
const details = document.querySelector("#productDetails");
const search = document.querySelector("#searchInput");
const category = document.querySelector("#categoryFilter");
const sort = document.querySelector("#sortProducts");
const wished = document.querySelector("#savedOnly");
const available = document.querySelector("#availableOnly");
const count = document.querySelector("#results");
let catalog = [];
function renderProduct(p, detail = false) {
  const node = document.createElement(detail ? "div" : "article");
  node.className = detail ? "product-detail-grid" : "product-card";
  const url = "product.html?id=" + encodeURIComponent(p._id);
  node.innerHTML = `
 <a class="${detail ? "main-image-box" : "product-image"}" href="${url}"><img loading="${detail ? "eager" : "lazy"}"></a>
 <div class="${detail ? "product-details-content" : "product-info"}">
 <p class="product-category"></p>
 ${detail ? "<h1></h1>" : `<h3><a href="${url}"></a></h3>`}
 <div class="price-row"><span class="new-price"></span></div>
 <p class="description"></p>
 <p class="inventory"></p>
 <button class="add-cart">Add to bag</button>
 <button class="${detail ? "save-detail" : "wishlist-btn"}" aria-label="Save to wishlist"></button>
 </div>`;
  const img = node.querySelector("img");
  img.src = "/uploads/" + encodeURIComponent(p.image);
  img.alt = p.name;
  img.onerror = () => {
    img.onerror = null;
    img.src = "images/VASUNDHARA.jpeg";
  };
  node.querySelector(".product-category").textContent = p.category;
  node.querySelector("h1,h3 a").textContent = p.name;
  node.querySelector(".new-price").textContent =
    "₹" + p.price.toLocaleString("en-IN");
  if (detail) node.querySelector(".description").textContent = p.description;
  node.querySelector(".inventory").textContent =
    p.stock > 0
      ? p.stock < 4
        ? `Only ${p.stock} left`
        : "In stock"
      : "Sold out";
  const add = node.querySelector(".add-cart");
  add.disabled = !(p.stock > 0);
  add.onclick = () => addToCart({ ...p, image: img.src });
  const save = node.querySelector("[aria-label]");
  function mark() {
    const on = saved.has(p._id);
    save.classList.toggle("active", on);
    save.setAttribute("aria-pressed", on);
    save.textContent = detail
      ? on
        ? "♥ Saved"
        : "♡ Save for later"
      : on
        ? "♥"
        : "♡";
  }
  mark();
  save.onclick = () => {
    if (saved.has(p._id)) saved.delete(p._id);
    else saved.add(p._id);
    localStorage.setItem("wishlist", JSON.stringify([...saved]));
    mark();
    if (wished?.checked) render();
  };
  return node;
}
function render() {
  let list = catalog.slice();
  if (search) {
    const q = search.value.trim().toLowerCase();
    list = list.filter(
      (p) =>
        (!wished.checked || saved.has(p._id)) &&
        (!available.checked || p.stock > 0) &&
        (category.value === "All" || category.value === p.category) &&
        [p.name, p.description, p.category].join(" ").toLowerCase().includes(q),
    );
    if (sort.value !== "featured")
      list.sort(
        (a, b) => (a.price - b.price) * (sort.value === "low-high" ? 1 : -1),
      );
    count.textContent = list.length + " item" + (list.length === 1 ? "" : "s");
  } else {
    list = list
      .filter((p) => p._id !== params.get("id") && p.stock > 0)
      .slice(0, 4);
    if (details) grid.closest("section").hidden = !list.length;
  }
  grid.replaceChildren(...list.map((p) => renderProduct(p)));
  if (!list.length)
    grid.innerHTML =
      '<p class="empty">No pieces to show. <a href="shop.html">View all collections</a></p>';
}
async function load() {
  grid.textContent = "Loading collection…";
  try {
    const response = await fetch("/api/products");
    if (!response.ok) throw Error();
    catalog = await response.json();
    const categoriesInStore = new Set(catalog.map((p) => p.category));
    for (const link of document.querySelectorAll(
      '.category-grid a[href*="?category="], footer a[href*="?category="]',
    )) {
      const present = categoriesInStore.has(
        new URL(link.href).searchParams.get("category"),
      );
      (link.closest("li") || link).hidden = !present;
    }
    const categoriesSection = document.querySelector(".categories");
    if (categoriesSection)
      categoriesSection.hidden = !categoriesSection.querySelector(
        ".category-card:not([hidden])",
      );
    if (details) {
      const p = catalog.find((p) => p._id === params.get("id"));
      if (p) {
        details.replaceChildren(renderProduct(p, true));
        document.title = p.name + " | Vasundhara";
        const meta = document.querySelector('meta[name="description"]');
        if (meta)
          meta.content = [
            p.name,
            p.category,
            "₹" + p.price.toLocaleString("en-IN"),
            p.description,
          ]
            .filter(Boolean)
            .join(" · ")
            .slice(0, 160);
      } else
        details.innerHTML =
          '<h1>Item unavailable</h1><a href="shop.html">Back to the shop</a>';
    }
    if (search) {
      const categories = new Set(
        [...catalog.map((p) => p.category), params.get("category")].filter(
          Boolean,
        ),
      );
      category.replaceChildren(new Option("All categories", "All"));
      for (const value of categories) category.add(new Option(value, value));
      category.value = params.get("category") || "All";
      wished.checked = params.has("saved");
      for (const control of [search, sort, category, wished, available])
        control.oninput = render;
    }
    render();
  } catch {
    if (details) details.textContent = "Product details unavailable.";
    grid.innerHTML =
      '<p class="empty">Collection unavailable. <button>Try again</button></p>';
    grid.querySelector("button").onclick = load;
  }
}
load();
