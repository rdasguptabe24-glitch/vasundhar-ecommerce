const form = document.querySelector("#productForm");
const list = document.querySelector("#productList");
const byId = (id) => document.getElementById(id);
const token = localStorage.getItem("token");
if (!token || localStorage.getItem("role") !== "admin")
  location.replace("login.html");
function logout() {
  for (const key of ["token", "user", "role", "cart"])
    localStorage.removeItem(key);
  location.assign("login.html");
}
async function request(path, method = "GET", body) {
  const headers = { Authorization: "Bearer " + token };
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const response = await fetch("/api" + path, { method, headers, body });
  const data = await response.json();
  if (!response.ok) throw Error(data.message);
  return data;
}
function resetProductForm() {
  form.reset();
  byId("productId").value = "";
  byId("image").value = "";
  form.previousStock = undefined;
  byId("formTitle").textContent = "Add product";
}
form.onsubmit = async (event) => {
  event.preventDefault();
  const submit = form.querySelector(".save-btn");
  submit.disabled = true;
  try {
    const image = byId("imageFile").files[0];
    if (image) {
      if (image.size > 4 * 1024 * 1024)
        throw Error("Choose an image up to 4 MB.");
      const data = new FormData();
      data.append("image", image);
      byId("image").value = (await request("/upload", "POST", data)).filename;
    }
    const id = byId("productId").value;
    const product = Object.fromEntries(
      ["name", "image", "category", "description"].map((field) => [
        field,
        byId(field).value,
      ]),
    );
    product.price = Number(byId("price").value);
    product.stock = Number(byId("stock").value);
    product.previousStock = form.previousStock;
    await request(
      id ? "/products/" + id : "/products",
      id ? "PUT" : "POST",
      product,
    );
    resetProductForm();
    await loadProducts();
  } catch (e) {
    alert(e.message);
  } finally {
    submit.disabled = false;
  }
};
async function loadProducts() {
  const products = await request("/products");
  byId("productCount").textContent = products.length;
  byId("stockCount").textContent = products.filter((p) => p.stock > 0).length;
  byId("categoryCount").textContent = new Set(
    products.map((p) => p.category),
  ).size;
  list.replaceChildren();
  for (const p of products) {
    const row = document.createElement("div");
    const label = document.createElement("span");
    label.textContent =
      p.name + " · ₹" + p.price + " · " + p.stock + " in stock";
    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.onclick = () => {
      resetProductForm();
      byId("formTitle").textContent = "Edit product";
      byId("productId").value = p._id;
      form.previousStock = p.stock;
      for (const field of [
        "name",
        "price",
        "image",
        "category",
        "description",
        "stock",
      ])
        byId(field).value = p[field] ?? "";
      byId("name").focus();
    };
    const remove = document.createElement("button");
    remove.textContent = "Delete";
    remove.onclick = async () => {
      if (!confirm("Delete " + p.name + "?")) return;
      try {
        await request("/products/" + p._id, "DELETE");
        resetProductForm();
        await loadProducts();
      } catch (e) {
        alert(e.message);
      }
    };
    row.append(label, edit, remove);
    list.append(row);
  }
}
loadProducts().catch((e) => (list.textContent = e.message));

document.getElementById("logoutBtn").addEventListener("click", logout);

document
  .getElementById("resetProductFormBtn")
  .addEventListener("click", resetProductForm);
