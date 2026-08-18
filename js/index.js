/* ==========================================================================
   INDEX / HOME PAGE AUXILIARY LOGIC
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
    const productContainer = document.getElementById("featuredProducts");

    if (productContainer) {
        fetch("https://vasundhar-ecommerce-production.up.railway.app/products")
            .then(res => res.json())
            .then(products => {
                if (Array.isArray(products) && products.length > 0) {
                    const featured = products.slice(0, 4);
                    productContainer.innerHTML = featured.map(product => `
                        <div class="product-card">
                            <span class="product-badge">FEATURED</span>
                            <div class="product-image">
                                <img src="https://vasundhar-ecommerce-production.up.railway.app/uploads/${product.image}" alt="${product.name}" onerror="this.src='images/Saree.jpg'">
                            </div>
                            <div class="product-info">
                                <p class="product-category">${product.category || 'Saree'}</p>
                                <h3><a href="product.html?id=${product._id}">${product.name}</a></h3>
                                <div class="price-row">
                                    <span class="new-price">₹${Number(product.price).toLocaleString('en-IN')}</span>
                                </div>
                                <button class="add-cart" onclick="addToCart({id:'${product._id}', name:'${product.name.replace(/'/g, "\\'")}', price:${product.price}, image:'${product.image}', category:'${product.category}'})">
                                    <i class="fa-solid fa-bag-shopping"></i> Add to Bag
                                </button>
                            </div>
                        </div>
                    `).join("");
                }
            })
            .catch(err => {
                console.log("Featured API fetch info:", err);
            });
    }
});
