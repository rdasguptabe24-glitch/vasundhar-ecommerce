/* ==========================================================================
   PRODUCTS CATALOG & FILTER LOGIC
   ========================================================================== */

const FALLBACK_PRODUCTS = [
    {
        _id: "1",
        name: "Kardani Jamdani (Blush Pink)",
        category: "Saree",
        price: 2925,
        originalPrice: 3250,
        image: "KJ Pink AI model.jpeg",
        rating: 4.9,
        reviewsCount: 48,
        badge: "BESTSELLER"
    },
    {
        _id: "2",
        name: "Kardani Jamdani (Lemon Yellow)",
        category: "Saree",
        price: 2925,
        originalPrice: 3250,
        image: "KJ Yellow AI model.jpeg",
        rating: 4.8,
        reviewsCount: 35,
        badge: "NEW"
    },
    {
        _id: "3",
        name: "Banarasi Royal Silk Saree",
        category: "Saree",
        price: 4499,
        originalPrice: 5999,
        image: "Saree.jpg",
        rating: 5.0,
        reviewsCount: 52,
        badge: "LIMITED"
    },
    {
        _id: "4",
        name: "Chanderi Handblocked Kurti Set",
        category: "Kurti",
        price: 1899,
        originalPrice: 2499,
        image: "kurti.jpg",
        rating: 4.7,
        reviewsCount: 29,
        badge: "TRENDING"
    },
    {
        _id: "5",
        name: "Kundan & Temple Pearl Necklace Set",
        category: "Jewellery",
        price: 1499,
        originalPrice: 1999,
        image: "Jewellery.jpg",
        rating: 4.9,
        reviewsCount: 18,
        badge: "HOT"
    },
    {
        _id: "6",
        name: "Handcrafted Zardosi Velvet Lehenga",
        category: "Lehenga",
        price: 8999,
        originalPrice: 11999,
        image: "Saree.jpg",
        rating: 5.0,
        reviewsCount: 14,
        badge: "EXCLUSIVE"
    }
];

let allProducts = [...FALLBACK_PRODUCTS];

document.addEventListener("DOMContentLoaded", () => {
    const urlParams = new URLSearchParams(window.location.search);
    const selectedCategory = urlParams.get("category");

    const searchInput = document.getElementById("searchInput");
    const categoryFilter = document.getElementById("categoryFilter");
    const sortProducts = document.getElementById("sortProducts");

    if (categoryFilter && selectedCategory) {
        categoryFilter.value = selectedCategory;
    }

    fetchProductsFromAPI();

    // Event Listeners for Filters
    if (searchInput) searchInput.addEventListener("input", filterAndRenderProducts);
    if (categoryFilter) categoryFilter.addEventListener("change", filterAndRenderProducts);
    if (sortProducts) sortProducts.addEventListener("change", filterAndRenderProducts);
});

function fetchProductsFromAPI() {
    fetch("https://vasundhar-ecommerce-production.up.railway.app/products")
        .then(res => res.json())
        .then(data => {
            if (Array.isArray(data) && data.length > 0) {
                // Map backend items to consistent schema
                const apiItems = data.map(item => ({
                    _id: item._id,
                    name: item.name,
                    category: item.category || "Ethnic Wear",
                    price: Number(item.price),
                    originalPrice: Math.round(Number(item.price) * 1.15),
                    image: item.image ? `https://vasundhar-ecommerce-production.up.railway.app/uploads/${item.image}` : "Saree.jpg",
                    rating: 4.8,
                    reviewsCount: 24,
                    badge: "POPULAR"
                }));
                allProducts = [...apiItems, ...FALLBACK_PRODUCTS];
            }
            filterAndRenderProducts();
        })
        .catch(err => {
            console.log("Using rich fallback products catalog:", err);
            filterAndRenderProducts();
        });
}

function filterAndRenderProducts() {
    const searchInput = document.getElementById("searchInput");
    const categoryFilter = document.getElementById("categoryFilter");
    const sortProducts = document.getElementById("sortProducts");
    const productGrid = document.getElementById("productContainer");

    if (!productGrid) return;

    const searchText = searchInput ? searchInput.value.toLowerCase().trim() : "";
    const category = categoryFilter ? categoryFilter.value : "All";
    const sortBy = sortProducts ? sortProducts.value : "featured";

    let filtered = allProducts.filter(p => {
        const matchesSearch = p.name.toLowerCase().includes(searchText) || p.category.toLowerCase().includes(searchText);
        const matchesCategory = category === "All" || p.category.toLowerCase() === category.toLowerCase();
        return matchesSearch && matchesCategory;
    });

    // Sorting
    if (sortBy === "low-high") {
        filtered.sort((a, b) => a.price - b.price);
    } else if (sortBy === "high-low") {
        filtered.sort((a, b) => b.price - a.price);
    } else if (sortBy === "rating") {
        filtered.sort((a, b) => b.rating - a.rating);
    }

    if (filtered.length === 0) {
        productGrid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: var(--color-text-muted);">
                <i class="fa-solid fa-magnifying-glass" style="font-size: 3rem; color: var(--color-gold); margin-bottom: 16px;"></i>
                <h3 style="font-size: 1.5rem; color: var(--color-maroon-dark);">No Products Found</h3>
                <p>Try searching for a different keyword or resetting your category filter.</p>
            </div>
        `;
        return;
    }

    productGrid.innerHTML = filtered.map(product => {
        let imageSrc = product.image;
        if (!imageSrc.startsWith("http") && !imageSrc.startsWith("images/")) {
            imageSrc = `images/${imageSrc}`;
        }

        const discountPercent = product.originalPrice 
            ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
            : 10;

        return `
            <div class="product-card">
                ${product.badge ? `<span class="product-badge">${product.badge}</span>` : ''}
                <button class="wishlist-btn" onclick="this.classList.toggle('active')" title="Save to Wishlist">
                    <i class="fa-regular fa-heart"></i>
                </button>
                <div class="product-image">
                    <img src="${imageSrc}" alt="${product.name}" onerror="this.src='images/Saree.jpg'">
                </div>
                <div class="product-info">
                    <p class="product-category">${product.category}</p>
                    <h3><a href="product.html?id=${product._id}">${product.name}</a></h3>
                    <div class="product-rating">
                        ★★★★★ <span>(${product.rating})</span>
                    </div>
                    <div class="price-row">
                        <span class="new-price">₹${product.price.toLocaleString('en-IN')}</span>
                        ${product.originalPrice ? `<span class="old-price">₹${product.originalPrice.toLocaleString('en-IN')}</span>` : ''}
                        <span class="discount-tag">${discountPercent}% OFF</span>
                    </div>
                    <button class="add-cart" onclick="addToCart({id:'${product._id}', name:'${product.name.replace(/'/g, "\\'")}', price:${product.price}, image:'${product.image}', category:'${product.category}'})">
                        <i class="fa-solid fa-bag-shopping"></i> Add to Bag
                    </button>
                </div>
            </div>
        `;
    }).join("");
}