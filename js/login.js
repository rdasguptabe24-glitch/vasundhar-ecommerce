const form = document.getElementById("loginForm");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = document.getElementById("email").value;

  const password = document.getElementById("password").value;

  try {
    const response = await fetch("/api/login", {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify({
        email,
        password,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      alert(data.message);

      return;
    }

    localStorage.setItem("user", JSON.stringify(data.user));
    localStorage.setItem("token", data.token);
    localStorage.setItem("role", data.user.role);

    alert("Login Successful!");

    if (data.user.role === "admin") {
      window.location.href = "admin.html";
    } else {
      window.location.href =
        location.search === "?checkout" ? "cart.html" : "shop.html";
    }
  } catch (error) {
    console.error(error);

    alert("Something went wrong!");
  }
});
