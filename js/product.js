/* ==========================================================================
   PRODUCT DETAIL PAGE LOGIC
   ========================================================================== */

const MOCK_PRODUCTS = {
    "1": {
        _id: "1",
        name: "Kardani Jamdani (Blush Pink)",
        category: "Saree",
        price: 2925,
        originalPrice: 3250,
        image: "KJ Pink AI model.jpeg",
        description: "Handcrafted with supreme precision, this Blush Pink Kardani Jamdani Saree showcases intricate floral motifs woven directly on pure breathable cotton-silk fabric. Perfect for weddings, festivities, and regal morning celebrations.",
        rating: 4.9,
        reviewsCount: 48,
        fabric: "Pure Cotton Silk Jamdani",
        care: "Dry Clean Only. Store wrapped in muslin cloth."
    },
    "2": {
        _id: "2",
        name: "Kardani Jamdani (Lemon Yellow)",
        category: "Saree",
        price: 2925,
        originalPrice: 3250,
        image: "KJ Yellow AI model.jpeg",
        description: "A vibrant sunshine yellow Jamdani handloom creation featuring delicate gold zardosi weave highlights. Designed for sunlit haldi ceremonies and traditional family gatherings.",
        rating: 4.8,
        reviewsCount: 35,
        fabric: "Pure Jamdani Weave",
        care: "Dry Clean Only."
    },
    "3": {
        _id: "3",
        name: "Banarasi Royal Silk Saree",
        category: "Saree",
        price: 4499,
        originalPrice: 5999,
        image: "Saree.jpg",
        description: "Exquisite Banarasi Katan Silk woven with opulent gold kadwa zari work throughout the body and rich heavy pallu.",
        rating: 5.0,
        reviewsCount: 52,
        fabric: "100% Certified Katan Silk",
        care: "Dry Clean Only."
    },
    "4": {
        _id: "4",
        name: "Chanderi Handblocked Kurti Set",
        category: "Kurti",
        price: 1899,
        originalPrice: 2499,
        image: "kurti.jpg",
        description: "Elegant Chanderi silk-cotton kurti paired with matching trousers and a lightweight organza dupatta.",
        rating: 4.7,
        reviewsCount: 29,
        fabric: "Chanderi Silk Cotton",
        care: "Gentle Handwash or Dry Clean."
    }
};

document.addEventListener("DOMContentLoaded", () => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id") || "1";

    fetchProductDetail(id);
});

function fetchProductDetail(id) {
    const container = document.getElementById("productDetails");

    fetch(`https://vasundhar-ecommerce-production.up.railway.app/products/${id}`)
        .then(res => {
            if (!res.ok) throw new Error("API item not found");
            return res.json();
        })
        .then(product => {
            renderProductPage({
                _id: product._id,
                name: product.name,
                category: product.category || "Ethnic Wear",
                price: Number(product.price),
                originalPrice: Math.round(Number(product.price) * 1.15),
                image: product.image ? `https://vasundhar-ecommerce-production.up.railway.app/uploads/${product.image}` : "Saree.jpg",
                description: product.description || "Handcrafted traditional Indian attire curated with premium fabric and elegant detailing.",
                rating: 4.9,
                reviewsCount: 42,
                fabric: "Authentic Handloom Weave",
                care: "Dry Clean Only."
            });
        })
        .catch(err => {
            console.log("Using fallback product details:", err);
            const fallback = MOCK_PRODUCTS[id] || MOCK_PRODUCTS["1"];
            renderProductPage(fallback);
        });
}

function renderProductPage(product) {
    const container = document.getElementById("productDetails");
    if (!container) return;

    let imageSrc = product.image;
    if (!imageSrc.startsWith("http") && !imageSrc.startsWith("images/")) {
        imageSrc = `images/${imageSrc}`;
    }

    const discountPercent = product.originalPrice 
        ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
        : 10;

    container.innerHTML = `
        <div class="product-detail-grid">
            <!-- Left: Gallery -->
            <div class="product-gallery">
                <div class="gallery-thumbs">
                    <img src="${imageSrc}" class="thumb-img active" onclick="switchMainImage(this.src)">
                    <img src="images/Saree.jpg" class="thumb-img" onclick="switchMainImage(this.src)">
                    <img src="images/kurti.jpg" class="thumb-img" onclick="switchMainImage(this.src)">
                </div>
                <div class="main-image-box">
                    <img id="mainProductImage" src="${imageSrc}" alt="${product.name}">
                </div>
            </div>

            <!-- Right: Info -->
            <div class="product-details-content">
                <p class="product-category" style="color:var(--color-gold); font-weight:700; text-transform:uppercase; letter-spacing:2px; font-size:0.85rem;">
                    ${product.category}
                </p>
                <h1>${product.name}</h1>
                
                <div class="product-rating" style="margin: 12px 0;">
                    ★★★★★ <span style="color:var(--color-text-muted);">(${product.rating} | ${product.reviewsCount} Customer Reviews)</span>
                </div>

                <div class="price-box">
                    <span class="new-price" style="font-size:2.2rem; font-weight:700; color:var(--color-maroon-dark);">₹${product.price.toLocaleString('en-IN')}</span>
                    ${product.originalPrice ? `<span class="old-price" style="font-size:1.3rem;">₹${product.originalPrice.toLocaleString('en-IN')}</span>` : ''}
                    <span class="discount-tag" style="font-size:0.95rem; font-weight:700; color:#27AE60;">Save ${discountPercent}%</span>
                </div>
                <p style="font-size:0.85rem; color:var(--color-text-light); margin-top:-10px; margin-bottom:20px;">Inclusive of all taxes. Free Shipping on orders over ₹2,499</p>

                <p style="font-size:1.05rem; color:var(--color-text-muted); line-height:1.7; margin-bottom:24px;">
                    ${product.description}
                </p>

                <!-- Quantity Selector -->
                <div style="display:flex; align-items:center; gap:20px; margin-bottom:28px;">
                    <span style="font-weight:600; color:var(--color-text-main);">Quantity:</span>
                    <div class="qty-selector">
                        <button onclick="adjustDetailQty(-1)">-</button>
                        <input type="text" id="detailQtyInput" value="1" readonly>
                        <button onclick="adjustDetailQty(1)">+</button>
                    </div>
                </div>

                <!-- Action Buttons -->
                <div style="display:flex; gap:16px; margin-bottom:32px; flex-wrap:wrap;">
                    <button class="btn-primary" style="flex:1; min-width:200px;" onclick="addDetailToBag('${product._id}', '${product.name.replace(/'/g, "\\'")}', ${product.price}, '${product.image}', '${product.category}')">
                        <i class="fa-solid fa-bag-shopping"></i> Add to Bag
                    </button>
                    <button class="btn-secondary" style="width:50px; padding:0; display:flex; align-items:center; justify-content:center;" title="Wishlist" onclick="this.classList.toggle('active')">
                        <i class="fa-regular fa-heart"></i>
                    </button>
                </div>

                <!-- Pincode Estimator -->
                <div style="background:var(--color-bg-secondary); padding:20px; border-radius:var(--radius-md); border:1px solid var(--color-border); margin-bottom:28px;">
                    <h4 style="font-family:var(--font-body); font-size:0.95rem; font-weight:700; margin-bottom:10px;"><i class="fa-solid fa-truck"></i> Check Delivery & Pincode</h4>
                    <div style="display:flex; gap:10px;">
                        <input type="text" id="pincodeInput" placeholder="Enter 6-digit Pincode" style="padding:10px 14px; border:1px solid var(--color-border); border-radius:var(--radius-sm); outline:none; font-size:0.9rem; flex:1;">
                        <button class="btn-primary" style="padding:10px 20px; font-size:0.85rem;" onclick="checkPincode()">Check</button>
                    </div>
                    <p id="pincodeResult" style="font-size:0.85rem; margin-top:8px; color:var(--color-text-muted);"></p>
                </div>

                <!-- Product Specifications -->
                <div style="border-top:1px solid var(--color-border); padding-top:20px;">
                    <div style="margin-bottom:12px;"><strong>Fabric & Material:</strong> ${product.fabric}</div>
                    <div><strong>Care Instructions:</strong> ${product.care}</div>
                </div>
            </div>
        </div>
    `;

    renderRelatedProducts(product.category);
}

function switchMainImage(src) {
    const mainImg = document.getElementById("mainProductImage");
    if (mainImg) mainImg.src = src;
    document.querySelectorAll(".thumb-img").forEach(thumb => {
        thumb.classList.toggle("active", thumb.src === src);
    });
}

function adjustDetailQty(delta) {
    const input = document.getElementById("detailQtyInput");
    if (input) {
        let val = parseInt(input.value) || 1;
        val += delta;
        if (val < 1) val = 1;
        input.value = val;
    }
}

function addDetailToBag(id, name, price, image, category) {
    const input = document.getElementById("detailQtyInput");
    const qty = input ? parseInt(input.value) || 1 : 1;
    
    addToCart({
        id: id,
        name: name,
        price: price,
        image: image,
        category: category,
        quantity: qty
    });
}

function checkPincode() {
    const pin = document.getElementById("pincodeInput").value.trim();
    const result = document.getElementById("pincodeResult");
    if (!pin || pin.length !== 6 || isNaN(pin)) {
        result.style.color = "#E74C3C";
        result.textContent = "Please enter a valid 6-digit Indian Pincode.";
        return;
    }
    result.style.color = "#27AE60";
    result.innerHTML = `✓ Express Delivery available for <strong>${pin}</strong>. Estimated delivery: 3-5 business days.`;
}

function renderRelatedProducts(category) {
    const grid = document.getElementById("relatedProductsGrid");
    if (!grid) return;

    const related = [
        { _id: "1", name: "Kardani Jamdani (Blush Pink)", price: 2925, image: "KJ Pink AI model.jpeg", category: "Saree" },
        { _id: "2", name: "Kardani Jamdani (Lemon Yellow)", price: 2925, image: "KJ Yellow AI model.jpeg", category: "Saree" },
        { _id: "3", name: "Banarasi Royal Silk Saree", price: 4499, image: "Saree.jpg", category: "Saree" },
        { _id: "4", name: "Chanderi Handblocked Kurti Set", price: 1899, image: "kurti.jpg", category: "Kurti" }
    ];

    grid.innerHTML = related.map(p => `
        <div class="product-card">
            <div class="product-image">
                <img src="images/${p.image}" alt="${p.name}" onerror="this.src='images/Saree.jpg'">
            </div>
            <div class="product-info">
                <p class="product-category">${p.category}</p>
                <h3><a href="product.html?id=${p._id}">${p.name}</a></h3>
                <div class="price-row">
                    <span class="new-price">₹${p.price.toLocaleString('en-IN')}</span>
                </div>
                <button class="add-cart" onclick="addToCart({id:'${p._id}', name:'${p.name}', price:${p.price}, image:'${p.image}', category:'${p.category}'})">
                    Add to Bag
                </button>
            </div>
        </div>
    `).join("");
}
