/* ==========================================================================
   FULL CART PAGE & CHECKOUT MODAL LOGIC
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

    let subtotal = cart.reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 1)), 0);
    const shippingFee = subtotal >= 2499 ? 0 : 150;
    const discountAmount = isDiscountApplied ? Math.round(subtotal * discountRate) : 0;
    const finalAmount = subtotal - discountAmount + shippingFee;

    // Check if user has provided a real Razorpay Key
    const customKey = localStorage.getItem("RAZORPAY_KEY") || window.RAZORPAY_KEY;
    if (customKey && customKey.startsWith("rzp_") && typeof Razorpay !== "undefined") {
        const options = {
            "key": customKey,
            "amount": finalAmount * 100,
            "currency": "INR",
            "name": "Vasundhara Traditional Elegance",
            "description": "Payment for Handcrafted Order",
            "image": "images/VASUNDHARA.jpeg",
            "handler": function (response) {
                finalizeOrder(finalAmount, "Razorpay Online", response.razorpay_payment_id);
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
        // Open sleek Checkout Modal (COD, UPI, Card)
        openCheckoutModal(finalAmount);
    }
}

function openCheckoutModal(totalAmount) {
    let modal = document.getElementById("checkoutModal");
    if (!modal) {
        const modalHTML = `
            <div class="nav-overlay open" id="checkoutOverlay"></div>
            <div id="checkoutModal" style="position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); width:90%; max-width:540px; background:#FFFFFF; border-radius:var(--radius-md); box-shadow:0 20px 50px rgba(0,0,0,0.3); z-index:3000; padding:30px; border:1px solid var(--color-border-gold); max-height:90vh; overflow-y:auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; border-bottom:1px solid var(--color-border); padding-bottom:12px;">
                    <h3 style="font-size:1.6rem; color:var(--color-maroon-dark);">Complete Your Order</h3>
                    <button id="closeCheckoutBtn" style="background:none; border:none; font-size:1.4rem; cursor:pointer; color:var(--color-text-muted);"><i class="fa-solid fa-xmark"></i></button>
                </div>

                <form id="modalCheckoutForm">
                    <h4 style="font-family:var(--font-body); font-size:0.95rem; font-weight:700; margin-bottom:12px; color:var(--color-maroon);"><i class="fa-solid fa-truck-fast"></i> Shipping Address</h4>
                    
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:12px;">
                        <div>
                            <label style="display:block; font-size:0.8rem; font-weight:600; margin-bottom:4px;">Full Name *</label>
                            <input type="text" id="custName" required placeholder="Priya Sharma" style="width:100%; padding:10px; border:1px solid var(--color-border); border-radius:var(--radius-sm); outline:none;">
                        </div>
                        <div>
                            <label style="display:block; font-size:0.8rem; font-weight:600; margin-bottom:4px;">Phone Number *</label>
                            <input type="tel" id="custPhone" required placeholder="98765 43210" style="width:100%; padding:10px; border:1px solid var(--color-border); border-radius:var(--radius-sm); outline:none;">
                        </div>
                    </div>

                    <div style="margin-bottom:12px;">
                        <label style="display:block; font-size:0.8rem; font-weight:600; margin-bottom:4px;">Delivery Address *</label>
                        <input type="text" id="custAddress" required placeholder="House No, Street Area" style="width:100%; padding:10px; border:1px solid var(--color-border); border-radius:var(--radius-sm); outline:none;">
                    </div>

                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:20px;">
                        <div>
                            <label style="display:block; font-size:0.8rem; font-weight:600; margin-bottom:4px;">City / Town *</label>
                            <input type="text" id="custCity" required placeholder="Kolkata" style="width:100%; padding:10px; border:1px solid var(--color-border); border-radius:var(--radius-sm); outline:none;">
                        </div>
                        <div>
                            <label style="display:block; font-size:0.8rem; font-weight:600; margin-bottom:4px;">Pincode *</label>
                            <input type="text" id="custPin" required placeholder="700001" style="width:100%; padding:10px; border:1px solid var(--color-border); border-radius:var(--radius-sm); outline:none;">
                        </div>
                    </div>

                    <h4 style="font-family:var(--font-body); font-size:0.95rem; font-weight:700; margin-bottom:12px; color:var(--color-maroon);"><i class="fa-solid fa-credit-card"></i> Payment Method</h4>

                    <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:24px;">
                        <label style="display:flex; align-items:center; gap:10px; padding:12px; border:1px solid var(--color-border); border-radius:var(--radius-sm); cursor:pointer; background:var(--color-bg-secondary);">
                            <input type="radio" name="payMethod" value="Cash on Delivery (COD)" checked>
                            <strong>💵 Cash on Delivery (COD)</strong>
                        </label>

                        <label style="display:flex; align-items:center; gap:10px; padding:12px; border:1px solid var(--color-border); border-radius:var(--radius-sm); cursor:pointer;">
                            <input type="radio" name="payMethod" value="UPI Instant (GPay / PhonePe / Paytm)">
                            <strong>📱 UPI Instant (GPay / PhonePe / Paytm)</strong>
                        </label>

                        <label style="display:flex; align-items:center; gap:10px; padding:12px; border:1px solid var(--color-border); border-radius:var(--radius-sm); cursor:pointer;">
                            <input type="radio" name="payMethod" value="Debit / Credit Card">
                            <strong>💳 Debit / Credit Card</strong>
                        </label>
                    </div>

                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; font-size:1.1rem; font-weight:700; color:var(--color-maroon-dark); border-top:1px solid var(--color-border); padding-top:12px;">
                        <span>Total Payable:</span>
                        <span>₹${totalAmount.toLocaleString('en-IN')}</span>
                    </div>

                    <button type="submit" class="btn-primary" style="width:100%; padding:14px; font-size:1rem;">
                        Confirm & Place Order <i class="fa-solid fa-check-circle"></i>
                    </button>
                </form>
            </div>
        `;
        document.body.insertAdjacentHTML("beforeend", modalHTML);
    }

    modal = document.getElementById("checkoutModal");
    const overlay = document.getElementById("checkoutOverlay");
    const closeBtn = document.getElementById("closeCheckoutBtn");
    const form = document.getElementById("modalCheckoutForm");

    if (modal && overlay) {
        modal.style.display = "block";
        overlay.classList.add("open");
    }

    const closeModal = () => {
        if (modal) modal.style.display = "none";
        if (overlay) overlay.classList.remove("open");
    };

    if (closeBtn) closeBtn.onclick = closeModal;
    if (overlay) overlay.onclick = closeModal;

    if (form) {
        form.onsubmit = (e) => {
            e.preventDefault();
            const payMethod = form.querySelector('input[name="payMethod"]:checked').value;
            const name = document.getElementById("custName").value.trim();
            closeModal();
            finalizeOrder(totalAmount, payMethod, `PAY-${Math.floor(100000 + Math.random() * 900000)}`, name);
        };
    }
}

function finalizeOrder(amount, paymentMethod, transactionId, customerName = "Customer") {
    const cart = JSON.parse(localStorage.getItem("cart")) || [];
    const orderId = `VAS-${Math.floor(100000 + Math.random() * 900000)}`;

    const newOrder = {
        orderId: orderId,
        date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        items: cart,
        total: amount,
        paymentMethod: paymentMethod,
        transactionId: transactionId,
        status: "Processing",
        customerName: customerName
    };

    let orders = JSON.parse(localStorage.getItem("orders")) || [];
    orders.unshift(newOrder);
    localStorage.setItem("orders", JSON.stringify(orders));

    // Clear Cart
    localStorage.removeItem("cart");
    if (window.updateCartCount) updateCartCount();

    // Show Success Modal
    showOrderSuccessModal(newOrder);
}

function showOrderSuccessModal(order) {
    const successHTML = `
        <div class="nav-overlay open" id="successOverlay"></div>
        <div style="position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); width:90%; max-width:480px; background:#FFFFFF; border-radius:var(--radius-md); box-shadow:0 20px 50px rgba(0,0,0,0.3); z-index:3500; padding:36px 28px; text-align:center; border:2px solid var(--color-gold);">
            <div style="width:70px; height:70px; border-radius:50%; background:var(--color-bg-secondary); color:#27AE60; font-size:2.5rem; display:flex; align-items:center; justify-content:center; margin:0 auto 20px auto;">
                <i class="fa-solid fa-circle-check"></i>
            </div>
            <h2 style="font-size:2.2rem; color:var(--color-maroon-dark); margin-bottom:8px;">Order Placed!</h2>
            <p style="color:var(--color-text-muted); font-size:0.95rem; margin-bottom:20px;">Thank you for shopping with Vasundhara. Your handcrafted items are being prepared.</p>
            
            <div style="background:var(--color-bg-secondary); padding:16px; border-radius:var(--radius-sm); text-align:left; margin-bottom:24px; font-size:0.9rem;">
                <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
                    <strong>Order Number:</strong> <span>#${order.orderId}</span>
                </div>
                <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
                    <strong>Total Amount:</strong> <span>₹${order.total.toLocaleString('en-IN')}</span>
                </div>
                <div style="display:flex; justify-content:space-between;">
                    <strong>Payment Mode:</strong> <span>${order.paymentMethod}</span>
                </div>
            </div>

            <a href="index.html" class="btn-primary" style="width:100%;">Return to Store <i class="fa-solid fa-arrow-right"></i></a>
        </div>
    `;
    document.body.insertAdjacentHTML("beforeend", successHTML);
}
