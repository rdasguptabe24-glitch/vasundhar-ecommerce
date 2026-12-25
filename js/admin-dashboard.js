const token = localStorage.getItem("token");

if (!token) {
  window.location.href = "login.html";
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("role");
  localStorage.removeItem("user");

  window.location.href = "login.html";
}

async function loadDashboard() {
  try {
    const response = await fetch("/api/admin/dashboard", {
      headers: {
        Authorization: "Bearer " + token,
      },
    });

    const data = await response.json();
    if (!response.ok) throw Error(data.message);

    document.getElementById("stats").innerHTML = `
        <div class="dashboard-card">
            <h2>Total Products</h2>
            <h1>${data.products}</h1>
        </div>

        <div class="dashboard-card">
            <h2>Total Orders</h2>
            <h1>${data.orders}</h1>
        </div>

        <div class="dashboard-card">
            <h2>Pending Orders</h2>
            <h1>${data.pending}</h1>
        </div>

        <div class="dashboard-card">
            <h2>Captured payments</h2>
            <h1>₹${data.revenue}</h1>
        </div>
    `;
  } catch (error) {
    document.getElementById("stats").textContent = error.message;
  }
}

loadDashboard();

document.getElementById("logoutBtn").addEventListener("click", logout);
