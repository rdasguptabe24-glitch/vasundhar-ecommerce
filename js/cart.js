/* ==========================================================================
   FULL CART PAGE LOGIC
   ========================================================================== */

let isDiscountApplied = false;
let discountRate = 0.10; // 10% OFF for ELEGANCE10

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

    const cart = JSON.parse(localStorage.getItem("cart")) || [];

    if (cart.length === 0) {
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

    container.innerHTML = cart.map((item, index) => {
        const itemTotal = (item.price || 0) * (item.quantity || 1);
        subtotal += itemTotal;

        let imageSrc = item.image || "Saree.jpg";
        if (!imageSrc.startsWith("http") && !imageSrc.startsWith("images/")) {
            imageSrc = `images/${imageSrc}`;
        }

        return `
            <div style="display:flex; gap:20px; padding:20px 0; border-bottom:1px solid var(--color-border); align-items:center; flex-wrap:wrap;">
                <img src="${imageSrc}" alt="${item.name}" style="width:90px; height:110px; object-fit:cover; border-radius:var(--radius-sm);" onerror="this.src='images/Saree.jpg'">
                
                <div style="flex:1; min-width:200px;">
                    <p style="font-size:0.75rem; text-transform:uppercase; color:var(--color-gold); font-weight:700;">${item.category || 'Ethnic Wear'}</p>
                    <h4 style="font-size:1.1rem; color:var(--color-text-main); margin-bottom:4px;">${item.name}</h4>
                    <p style="color:var(--color-maroon); font-weight:700;">₹${(item.price || 0).toLocaleString('en-IN')}</p>
                </div>

                <div class="qty-selector">
                    <button onclick="updateCartItemQty(${index}, -1)">-</button>
                    <input type="text" value="${item.quantity || 1}" readonly style="width:40px;">
                    <button onclick="updateCartItemQty(${index}, 1)">+</button>
                </div>

                <div style="text-align:right; min-width:90px;">
                    <p style="font-size:1.1rem; font-weight:700; color:var(--color-maroon-dark);">₹${itemTotal.toLocaleString('en-IN')}</p>
                    <button onclick="removeCartItem(${index})" style="background:none; border:none; color:var(--color-maroon); font-size:0.85rem; margin-top:6px; cursor:pointer;">
                        <i class="fa-solid fa-trash"></i> Remove
                    </button>
                </div>
            </div>
        `;
    }).join("");

    // Calculate totals
    const shippingFee = subtotal >= 2499 || subtotal === 0 ? 0 : 150;
    const discountAmount = isDiscountApplied ? Math.round(subtotal * discountRate) : 0;
    const finalTotal = Math.max(0, subtotal - discountAmount + shippingFee);

    if (summarySubtotal) summarySubtotal.textContent = `₹${subtotal.toLocaleString('en-IN')}`;
    if (summaryShipping) summaryShipping.textContent = shippingFee === 0 ? "FREE" : `₹${shippingFee}`;
    if (grandTotal) grandTotal.textContent = `₹${finalTotal.toLocaleString('en-IN')}`;

    const discountRow = document.getElementById("promoDiscountRow");
    const discountVal = document.getElementById("summaryDiscount");
    if (discountRow && discountVal) {
        if (isDiscountApplied) {
            discountRow.style.display = "flex";
            discountVal.textContent = `-₹${discountAmount.toLocaleString('en-IN')}`;
        } else {
            discountRow.style.display = "none";
        }
    }

    // Update Shipping Bar
    const threshold = 2499;
    if (shippingProgress && shippingStatus) {
        if (subtotal >= threshold) {
            shippingProgress.style.width = "100%";
            shippingStatus.innerHTML = "🎉 You have unlocked <strong>FREE Express Shipping</strong>!";
        } else {
            const needed = threshold - subtotal;
            const percentage = Math.min((subtotal / threshold) * 100, 100);
            shippingProgress.style.width = `${percentage}%`;
            shippingStatus.innerHTML = `Add <strong>₹${needed.toLocaleString('en-IN')}</strong> more to unlock FREE Express Shipping!`;
        }
    }
}

function updateCartItemQty(index, delta) {
    let cart = JSON.parse(localStorage.getItem("cart")) || [];
    if (cart[index]) {
        cart[index].quantity = (cart[index].quantity || 1) + delta;
        if (cart[index].quantity <= 0) {
            cart.splice(index, 1);
        }
        localStorage.setItem("cart", JSON.stringify(cart));
        if (window.updateCartCount) updateCartCount();
        renderFullCart();
    }
}

function removeCartItem(index) {
    let cart = JSON.parse(localStorage.getItem("cart")) || [];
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
        msg.textContent = "✓ Promo Code 'ELEGANCE10' applied! 10% Discount unlocked.";
        renderFullCart();
    } else {
        msg.style.color = "#E74C3C";
        msg.textContent = "Invalid code. Try using 'ELEGANCE10' for 10% off.";
    }
}

function handleCheckout() {
    const cart = JSON.parse(localStorage.getItem("cart")) || [];
    if (cart.length === 0) {
        alert("Your shopping bag is empty!");
        return;
    }

    let subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const shippingFee = subtotal >= 2499 ? 0 : 150;
    const discountAmount = isDiscountApplied ? Math.round(subtotal * discountRate) : 0;
    const finalAmount = subtotal - discountAmount + shippingFee;

    // Check if Razorpay SDK is loaded
    if (typeof Razorpay !== "undefined") {
        const options = {
            "key": "rzp_test_placeholder", // Razorpay Key ID
            "amount": finalAmount * 100, // in paise
            "currency": "INR",
            "name": "Vasundhara Traditional Elegance",
            "description": "Payment for Handcrafted Order",
            "image": "images/VASUNDHARA.jpeg",
            "handler": function (response) {
                alert(`Order Placed Successfully! Payment ID: ${response.razorpay_payment_id}`);
                localStorage.removeItem("cart");
                window.location.href = "index.html";
            },
            "prefill": {
                "name": "Customer",
                "email": "customer@vasundhara.com",
                "contact": "9999999999"
            },
            "theme": {
                "color": "#6B1D2F"
            }
        };
        const rzp1 = new Razorpay(options);
        rzp1.open();
    } else {
        alert(`Checkout simulation for ₹${finalAmount.toLocaleString('en-IN')}.\nOrder has been registered!`);
        localStorage.removeItem("cart");
        window.location.href = "index.html";
    }
}
