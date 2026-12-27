/* ==========================================================================
   CART DRAWER & GLOBAL INTERACTIVITY LOGIC
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  initCartDrawer();
  initMobileNav();
  if (localStorage.getItem("token"))
    document.querySelectorAll('a[href="login.html"]').forEach((a) => {
      a.href =
        localStorage.getItem("role") === "admin"
          ? "admin.html"
          : "profile.html";
      a.title = "My account";
      if (!a.querySelector("i")) a.textContent = "My account";
    });
  updateCartCount();
});

// Toast notification display
function showToast(message, icon = "fa-check-circle") {
  let toastContainer = document.querySelector(".toast-container");
  if (!toastContainer) {
    toastContainer = document.createElement("div");
    toastContainer.className = "toast-container";
    document.body.appendChild(toastContainer);
  }

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  toast.setAttribute("role", "status");
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(100%)";
    toast.style.transition = "all 0.3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Global function to add product to cart
function addToCart(product) {
  let cart = readBag();

  // Normalize item format
  const item = {
    id: product.id || product._id,
    name: product.name || "Vasundhara Collection Item",
    price: Number(product.price) || 0,
    image: product.image || "Saree.jpg",
    category: product.category || "Ethnic Wear",
    stock: product.stock,
    quantity: product.quantity || 1,
  };

  const existingIndex = cart.findIndex((i) => String(i.id) === String(item.id));
  if (
    (cart[existingIndex]?.quantity || 0) + item.quantity >
    Math.min(product.stock, 99)
  )
    return showToast("Quantity limit reached");
  if (existingIndex > -1) {
    cart[existingIndex].quantity += item.quantity;
  } else {
    cart.push(item);
  }

  localStorage.setItem("cart", JSON.stringify(cart));
  updateCartCount();
  renderCartDrawerItems();
  openCartDrawer();
  showToast(`Added "${item.name}" to your bag!`);
}

// Update cart counter in header
function updateCartCount() {
  const cart = readBag();
  const totalCount = cart.reduce((sum, item) => sum + (item.quantity || 1), 0);

  document.querySelectorAll("#cart-count, .cart-count-badge").forEach((el) => {
    el.textContent = totalCount;
  });
}

// Initialize Slide-Out Cart Drawer
function initCartDrawer() {
  // Create cart drawer HTML structure if not already present
  if (!document.getElementById("cartDrawer")) {
    const drawerHTML = `
            <div class="nav-overlay" id="cartOverlay"></div>
            <div class="cart-drawer" id="cartDrawer">
                <div class="cart-drawer-header">
                    <h3>Your Shopping Bag (<span class="cart-count-badge">0</span>)</h3>
                    <button class="cart-drawer-close" id="closeCartBtn" aria-label="Close shopping bag"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="cart-drawer-body" id="cartDrawerBody">
                    <!-- Dynamic Cart Items -->
                </div>
                <div class="cart-drawer-footer">
                    <div class="shipping-status-text" id="shippingStatus">
                        Add ₹<span id="freeShippingRemain">2499</span> more for FREE Express Shipping!
                    </div>
                    <div class="free-shipping-bar">
                        <div class="free-shipping-progress" id="shippingProgress"></div>
                    </div>
                    <div class="cart-total-row">
                        <span>Subtotal:</span>
                        <span id="cartDrawerSubtotal">₹0</span>
                    </div>
                    <div class="cart-drawer-actions">
                        <a href="cart.html" class="btn-primary" style="width:100%;">View Bag & Checkout</a>
                        <a href="shop.html" class="btn-secondary" style="width:100%;">Continue Shopping</a>
                    </div>
                </div>
            </div>
        `;
    document.body.insertAdjacentHTML("beforeend", drawerHTML);
  }

  // Event listeners
  const cartButtons = document.querySelectorAll(".cart-icon, [data-open-cart]");
  const cartDrawer = document.getElementById("cartDrawer");
  const cartOverlay = document.getElementById("cartOverlay");
  const closeCartBtn = document.getElementById("closeCartBtn");

  cartButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      // If on cart.html page, default link works, otherwise open drawer
      if (!/\/cart(?:\.html)?\/?$/.test(window.location.pathname)) {
        e.preventDefault();
        openCartDrawer();
      }
    });
  });

  if (closeCartBtn) closeCartBtn.addEventListener("click", closeCartDrawer);
  if (cartOverlay) cartOverlay.addEventListener("click", closeCartDrawer);

  renderCartDrawerItems();
}

function openCartDrawer() {
  const cartDrawer = document.getElementById("cartDrawer");
  const cartOverlay = document.getElementById("cartOverlay");
  if (cartDrawer && cartOverlay) {
    cartDrawer.classList.add("open");
    cartOverlay.classList.add("open");
    renderCartDrawerItems();
  }
}

function closeCartDrawer() {
  const cartDrawer = document.getElementById("cartDrawer");
  const cartOverlay = document.getElementById("cartOverlay");
  if (cartDrawer && cartOverlay) {
    cartDrawer.classList.remove("open");
    cartOverlay.classList.remove("open");
  }
}

// Render dynamic items inside drawer
function renderCartDrawerItems() {
  const body = document.getElementById("cartDrawerBody");
  const subtotalEl = document.getElementById("cartDrawerSubtotal");
  const progressEl = document.getElementById("shippingProgress");

  const statusText = document.getElementById("shippingStatus");

  if (!body) return;

  const cart = readBag();

  if (cart.length === 0) {
    body.innerHTML = `
            <div style="text-align: center; padding: 40px 10px; color: var(--color-text-muted);">
                <i class="fa-solid fa-bag-shopping" style="font-size: 3rem; color: var(--color-gold); margin-bottom: 16px;"></i>
                <p style="font-size: 1.1rem; font-weight: 600; color: var(--color-maroon-dark);">Your bag is empty</p>
                <p style="font-size: 0.9rem; margin-top: 8px;">Explore our handcrafted collection to add items.</p>
            </div>
        `;
    if (subtotalEl) subtotalEl.textContent = "₹0";
    if (progressEl) progressEl.style.width = "0%";
    return;
  }

  let subtotal = 0;
  body.innerHTML = cart
    .map((item, index) => {
      const itemTotal = (item.price || 0) * (item.quantity || 1);
      subtotal += itemTotal;

      // Image URL handling
      let imageSrc = item.image || "Saree.jpg";
      if (!imageSrc.startsWith("http") && !imageSrc.startsWith("images/")) {
        imageSrc = `images/${escapeText(imageSrc)}`;
      }

      return `
            <div class="cart-drawer-item">
                <img src="${escapeText(imageSrc)}" alt="${escapeText(item.name)}">
                <div class="cart-drawer-item-info">
                    <div class="cart-drawer-item-title">${escapeText(item.name)}</div>
                    <div class="cart-drawer-item-price">₹${(item.price || 0).toLocaleString("en-IN")}</div>
                    <div class="cart-qty-ctrl">
                        <button data-index="${index}" data-step="-1">-</button>
                        <span>${item.quantity || 1}</span>
                        <button data-index="${index}" data-step="1">+</button>
                        <button data-index="${index}" aria-label="Remove item" style="margin-left: auto; border:none; background:none; color: var(--color-maroon); font-size: 0.85rem;"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
            </div>
        `;
    })
    .join("");
  bindBagControls(body, changeDrawerQty, removeDrawerItem);

  if (subtotalEl)
    subtotalEl.textContent = `₹${subtotal.toLocaleString("en-IN")}`;

  // Free shipping threshold = 2499
  const threshold = 2499;
  if (progressEl && statusText) {
    if (subtotal >= threshold) {
      progressEl.style.width = "100%";
      statusText.innerHTML =
        "🎉 Congratulations! You unlocked <strong>FREE Express Shipping</strong>!";
    } else {
      const needed = threshold - subtotal;
      const percentage = Math.min((subtotal / threshold) * 100, 100);
      progressEl.style.width = `${percentage}%`;
      statusText.innerHTML = `Add <strong>₹${needed.toLocaleString("en-IN")}</strong> more for FREE Express Shipping!`;
    }
  }
}

function changeDrawerQty(index, delta) {
  let cart = readBag();
  if (cart[index]) {
    if (
      delta > 0 &&
      cart[index].quantity >= Math.min(cart[index].stock ?? 99, 99)
    )
      return showToast("Quantity limit reached");
    cart[index].quantity += delta;
    if (cart[index].quantity <= 0) {
      cart.splice(index, 1);
    }
    localStorage.setItem("cart", JSON.stringify(cart));
    updateCartCount();
    renderCartDrawerItems();
  }
}

function removeDrawerItem(index) {
  let cart = readBag();
  if (cart[index]) {
    const removedName = cart[index].name;
    cart.splice(index, 1);
    localStorage.setItem("cart", JSON.stringify(cart));
    updateCartCount();
    renderCartDrawerItems();
    showToast(`Removed "${removedName}" from bag`);
  }
}

// Mobile Nav Toggle
function initMobileNav() {
  const mobileBtn = document.querySelector(".mobile-toggle");
  let mobileNav = document.querySelector(".mobile-nav");
  let navOverlay = document.getElementById("mobileNavOverlay");

  if (mobileBtn && !mobileNav) {
    mobileNav = document.createElement("div");
    mobileNav.className = "mobile-nav";
    mobileNav.innerHTML = `
            <div class="mobile-nav-header">
                <span class="logo-text">VASUNDHARA</span>
                <button id="closeMobileNav" aria-label="Close navigation" style="background:none; border:none; font-size:1.3rem; color:var(--color-maroon);"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <ul class="mobile-nav-links">
                <li><a href="index.html">Home</a></li>
                <li><a href="shop.html">Shop Collection</a></li>
                <li><a href="shop.html?category=Saree">Sarees</a></li>
                <li><a href="shop.html?category=Kurti">Kurtis</a></li>
                <li><a href="about.html">About Us</a></li>
                <li><a href="contact.html">Contact Us</a></li>
                <li><a href="login.html">Account / Login</a></li>
            </ul>
        `;
    document.body.appendChild(mobileNav);

    navOverlay = document.createElement("div");
    navOverlay.className = "nav-overlay";
    navOverlay.id = "mobileNavOverlay";
    document.body.appendChild(navOverlay);
  }

  if (mobileBtn && mobileNav && navOverlay) {
    mobileBtn.addEventListener("click", () => {
      mobileNav.classList.add("open");
      navOverlay.classList.add("open");
    });

    const closeBtn = document.getElementById("closeMobileNav");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        mobileNav.classList.remove("open");
        navOverlay.classList.remove("open");
      });
    }
    navOverlay.addEventListener("click", () => {
      mobileNav.classList.remove("open");
      navOverlay.classList.remove("open");
    });
  }
}
function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
function readBag() {
  try {
    return JSON.parse(localStorage.getItem("cart") || "[]").filter(
      (i) =>
        i &&
        typeof i.image === "string" &&
        Number.isInteger(i.quantity) &&
        i.quantity > 0 &&
        Number.isFinite(i.price),
    );
  } catch {
    return [];
  }
}

function bindBagControls(container, change, remove) {
  for (const button of container.querySelectorAll("button[data-index]")) {
    const { index, step } = button.dataset;
    button.onclick = () =>
      step ? change(Number(index), Number(step)) : remove(Number(index));
  }
}
