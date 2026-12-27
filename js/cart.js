/* ==========================================================================
   FULL CART PAGE, CHECKOUT & RAZORPAY LOGIC
   ========================================================================== */

let isDiscountApplied = false;
let discountRate = 0.1; // 10% OFF for ELEGANCE10

document.addEventListener("DOMContentLoaded", () => {
  renderFullCart();

  const checkoutBtn = document.getElementById("checkoutBtn");
  if (checkoutBtn) {
    checkoutBtn.addEventListener("click", handleCheckout);
  }
});

function renderFullCart() {
  const container = document.getElementById("cart-items");
  const summarySubtotal = document.getElementById("summarySubtotal");
  const summaryShipping = document.getElementById("summaryShipping");
  const grandTotal = document.getElementById("grand-total");
  const shippingProgress = document.getElementById("cartShippingProgress");
  const shippingStatus = document.getElementById("cartShippingStatus");

  if (!container) return;

  const cart = readBag();

  if (cart.length === 0) {
    document.querySelector("#delivery").hidden = true;
    document.querySelector("#secureCheckout").hidden = true;
    document.querySelector("#checkoutNotice").textContent = "";
    document.querySelector("#checkoutBtn").disabled = true;
    document.querySelector("#checkoutBtn").textContent = "Bag empty";
    document.querySelector("#promoDiscountRow").style.display = "none";
    shippingStatus.textContent = "Add items to calculate delivery.";
    container.innerHTML = `
            <div style="text-align:center; padding:60px 20px;">
                <i class="fa-solid fa-bag-shopping" style="font-size:3.5rem; color:var(--color-gold); margin-bottom:16px;"></i>
                <h3 style="font-size:1.6rem; color:var(--color-maroon-dark);">Your Bag is Empty</h3>
                <p style="color:var(--color-text-muted); margin-bottom:24px;">Looks like you haven't added any handcrafted items yet.</p>
                <a href="shop.html" class="btn-primary">Explore Shop Collection</a>
            </div>
        `;

    if (summarySubtotal) summarySubtotal.textContent = "₹0";
    if (summaryShipping) summaryShipping.textContent = "₹0";
    if (grandTotal) grandTotal.textContent = "₹0";
    if (shippingProgress) shippingProgress.style.width = "0%";
    return;
  }

  let subtotal = 0;

  container.innerHTML = cart
    .map((item, index) => {
      const itemTotal = (item.price || 0) * (item.quantity || 1);
      subtotal += itemTotal;

      let imageSrc = item.image || "Saree.jpg";
      if (!imageSrc.startsWith("http") && !imageSrc.startsWith("images/")) {
        imageSrc = `images/${escapeText(imageSrc)}`;
      }

      return `
            <div style="display:flex; gap:20px; padding:20px 0; border-bottom:1px solid var(--color-border); align-items:center; flex-wrap:wrap;">
                <img src="${escapeText(imageSrc)}" alt="${escapeText(item.name)}" style="width:90px; height:110px; object-fit:cover; border-radius:var(--radius-sm);">
                
                <div style="flex:1; min-width:200px;">
                    <p style="font-size:0.75rem; text-transform:uppercase; color:var(--color-gold); font-weight:700;">${escapeText(item.category)}</p>
                    <h4 style="font-size:1.1rem; color:var(--color-text-main); margin-bottom:4px;">${escapeText(item.name)}</h4>
                    <p style="color:var(--color-maroon); font-weight:700;">₹${(item.price || 0).toLocaleString("en-IN")}</p>
                </div>

                <div class="qty-selector">
                    <button data-index="${index}" data-step="-1">-</button>
                    <input type="text" value="${item.quantity || 1}" readonly style="width:40px;">
                    <button data-index="${index}" data-step="1">+</button>
                </div>

                <div style="text-align:right; min-width:90px;">
                    <p style="font-size:1.1rem; font-weight:700; color:var(--color-maroon-dark);">₹${itemTotal.toLocaleString("en-IN")}</p>
                    <button data-index="${index}" aria-label="Remove item" style="background:none; border:none; color:var(--color-maroon); font-size:0.85rem; margin-top:6px; cursor:pointer;">
                        <i class="fa-solid fa-trash"></i> Remove
                    </button>
                </div>
            </div>
        `;
    })
    .join("");
  bindBagControls(container, updateCartItemQty, removeCartItem);

  // Calculate totals
  const shippingFee = subtotal >= 2499 || subtotal === 0 ? 0 : 150;
  const discountAmount = isDiscountApplied
    ? Math.round(subtotal * discountRate)
    : 0;
  const finalTotal = Math.max(0, subtotal - discountAmount + shippingFee);

  if (summarySubtotal)
    summarySubtotal.textContent = `₹${subtotal.toLocaleString("en-IN")}`;
  if (summaryShipping)
    summaryShipping.textContent =
      shippingFee === 0 ? "FREE" : `₹${shippingFee}`;
  if (grandTotal)
    grandTotal.textContent = `₹${finalTotal.toLocaleString("en-IN")}`;

  const discountRow = document.getElementById("promoDiscountRow");
  const discountVal = document.getElementById("summaryDiscount");
  if (discountRow && discountVal) {
    if (isDiscountApplied) {
      discountRow.style.display = "flex";
      discountVal.textContent = `-₹${discountAmount.toLocaleString("en-IN")}`;
    } else {
      discountRow.style.display = "none";
    }
  }

  // Update Shipping Bar
  const threshold = 2499;
  if (shippingProgress && shippingStatus) {
    if (subtotal >= threshold) {
      shippingProgress.style.width = "100%";
      shippingStatus.innerHTML =
        "🎉 You have unlocked <strong>FREE Express Shipping</strong>!";
    } else {
      const needed = threshold - subtotal;
      const percentage = Math.min((subtotal / threshold) * 100, 100);
      shippingProgress.style.width = `${percentage}%`;
      shippingStatus.innerHTML = `Add <strong>₹${needed.toLocaleString("en-IN")}</strong> more to unlock FREE Express Shipping!`;
    }
  }
}

function updateCartItemQty(index, delta) {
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
    if (window.updateCartCount) updateCartCount();
    renderFullCart();
  }
}

function removeCartItem(index) {
  let cart = readBag();
  if (cart[index]) {
    cart.splice(index, 1);
    localStorage.setItem("cart", JSON.stringify(cart));
    if (window.updateCartCount) updateCartCount();
    renderFullCart();
  }
}

function applyPromoCode() {
  const input = document.getElementById("promoCodeInput");
  const msg = document.getElementById("promoMessage");
  if (!input || !msg) return;

  const code = input.value.trim().toUpperCase();
  if (code === "ELEGANCE10") {
    isDiscountApplied = true;
    msg.style.color = "#27AE60";
    msg.textContent =
      "✓ Promo Code 'ELEGANCE10' applied! 10% Discount unlocked.";
    renderFullCart();
  } else {
    isDiscountApplied = false;
    renderFullCart();
    msg.style.color = "#E74C3C";
    msg.textContent = "Invalid code. Try using 'ELEGANCE10' for 10% off.";
  }
}

async function postCheckout(path, body) {
  const res = await fetch("/api" + path, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + localStorage.getItem("token"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (res.status === 401) {
    location.assign("login.html?checkout");
    throw Error("Sign in again.");
  }
  const data = await res.json();
  if (!res.ok) throw Error(data.message);
  return data;
}
async function handleCheckout() {
  const items = readBag();
  const form = document.querySelector("#delivery");
  const btn = document.querySelector("#checkoutBtn");
  const msg = document.querySelector("#paymentMessage");
  if (!items.length) return showToast("Your bag is empty.");
  if (!localStorage.getItem("token"))
    return location.assign("login.html?checkout");
  if (!form.reportValidity()) return;
  if (!window.Razorpay) {
    msg.textContent = "Payment service unavailable. Please refresh.";
    return;
  }
  btn.disabled = true;
  msg.textContent = "Checking prices and availability…";
  const delivery = Object.fromEntries(new FormData(form));
  const subtotal = items.reduce((sum, i) => sum + i.quantity * i.price, 0);
  const total =
    subtotal +
    (subtotal >= 2499 ? 0 : 150) -
    (isDiscountApplied ? Math.round(subtotal / 10) : 0);
  try {
    const { key, order } = await postCheckout("/create-order", {
      items: items.map(({ id, quantity }) => ({ id, quantity })),
      promo: isDiscountApplied ? "ELEGANCE10" : "",
      total,
      delivery,
    });
    if (order.amount !== total * 100 || order.currency !== "INR")
      throw Error("Please check your bag total.");
    const testMode = key.startsWith("rzp_test_");
    if (testMode !== (btn.dataset.mode === "test"))
      throw Error("Payment settings changed. Refresh your bag.");
    msg.textContent = testMode ? "Test only. No charge or shipment." : "";
    let failed = false;
    let confirming = false;
    const checkout = new Razorpay({
      key,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      name: "Vasundhara",
      prefill: { name: delivery.name, contact: "+91" + delivery.phone },
      modal: {
        ondismiss() {
          if (confirming) return;
          msg.textContent = failed
            ? "Payment attempt failed. Your bag is saved."
            : "Checkout closed. Your bag is saved.";
          if (!testMode)
            msg.textContent +=
              " If you paid, check My orders before trying again.";
          btn.disabled = false;
        },
      },
      handler: async (response) => {
        if (confirming) return;
        confirming = true;
        btn.disabled = true;
        msg.textContent = "Confirming payment…";
        try {
          await postCheckout("/verify-payment", response);
          if (testMode) {
            msg.textContent =
              "Test payment verified. No charge or shipment. Stock and your bag are unchanged.";
            btn.disabled = false;
            return;
          }
          if (JSON.stringify(items) === JSON.stringify(readBag()))
            localStorage.removeItem("cart");
          location.assign("orders.html");
        } catch {
          if (testMode) {
            msg.textContent =
              "Test confirmation pending. Check Razorpay Test Mode.";
            return;
          }
          msg.innerHTML =
            'Payment confirmation pending. Check <a href="orders.html">My orders</a> before paying again. Contact us if charged.';
        }
      },
    });
    checkout.on("payment.failed", () => {
      if (confirming) return;
      failed = true;
      msg.textContent = "Payment attempt failed. Your bag is saved.";
    });
    checkout.open();
  } catch (e) {
    msg.textContent = e.message;
    btn.disabled = false;
  }
}

// Reconcile saved prices and availability before the shopper reviews the total.
async function refreshBag() {
  const before = readBag();
  if (!before.length) return;
  const button = document.querySelector("#checkoutBtn");
  button.disabled = true;
  try {
    const res = await fetch("/api/products");
    if (!res.ok) throw Error();
    const products = await res.json();
    const current = readBag();
    const updated = [];
    let changed = false;
    for (const item of current) {
      const p = products.find((p) => p._id === item.id);
      if (!p || !(p.stock > 0)) {
        changed = true;
        continue;
      }
      const quantity = Math.min(item.quantity, p.stock, 99);
      if (quantity !== item.quantity || p.price !== item.price) changed = true;
      updated.push({
        id: p._id,
        name: p.name,
        price: p.price,
        image: location.origin + "/uploads/" + encodeURIComponent(p.image),
        category: p.category,
        stock: p.stock,
        quantity,
      });
    }
    localStorage.setItem("cart", JSON.stringify(updated));
    renderFullCart();
    updateCartCount();
    if (changed)
      document.querySelector("#paymentMessage").textContent =
        "Your bag changed to reflect current prices and stock. Please review it before paying.";
  } catch {
    document.querySelector("#paymentMessage").textContent =
      "Could not refresh the bag. Prices will be checked at checkout.";
  }
  if (!readBag().length) return;
  try {
    const response = await fetch("/api/health", { cache: "no-store" });
    const health = await response.json();
    if (!readBag().length) return;
    if (
      !response.ok ||
      !health.connected ||
      !health.checkout ||
      !["test", "live"].includes(health.paymentMode)
    )
      throw Error();
    button.dataset.mode = health.paymentMode;
    if (health.paymentMode === "test") {
      if (
        localStorage.getItem("role") !== "admin" ||
        !localStorage.getItem("token")
      ) {
        document.querySelector("#checkoutNotice").textContent =
          "The store is open for browsing. Your bag is saved on this device.";
        button.textContent = "Checkout coming soon";
        return;
      }
      document.querySelector("#checkoutNotice").textContent =
        "Admin test only. Use fictional delivery details.";
      button.textContent = "Test payment only · No charge or shipment";
    } else {
      button.textContent = "Proceed to secure checkout";
      document.querySelector("#secureCheckout").hidden = false;
    }
    document.querySelector("#delivery").hidden = false;
    button.disabled = false;
  } catch {
    button.textContent = "Online checkout temporarily unavailable";
  }
}
document.addEventListener("DOMContentLoaded", refreshBag);

document
  .getElementById("applyPromoCodeBtn")
  .addEventListener("click", applyPromoCode);
