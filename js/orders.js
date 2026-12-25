const adminView = /\/admin-orders(?:\.html)?\/?$/.test(location.pathname);
const container = document.querySelector("#ordersContainer");
async function orders(path, options = {}) {
  const response = await fetch("/api" + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + localStorage.getItem("token"),
    },
  });
  if (response.status === 401) location.assign("login.html");
  const data = await response.json();
  if (!response.ok) throw Error(data.message);
  return data;
}
async function loadOrders() {
  try {
    const rows = await orders(adminView ? "/admin/orders" : "/orders");
    container.replaceChildren();
    if (!rows.length) container.textContent = "No orders yet.";
    for (const order of rows) {
      const card = document.createElement("article");
      card.className = "order-card";
      function line(value, tag = "p") {
        const el = document.createElement(tag);
        el.textContent = value;
        card.append(el);
      }
      line(
        new Date(order.createdAt).toLocaleDateString("en-IN") +
          " · #" +
          order._id,
      );
      line(
        order.status === "Review"
          ? "Payment received · stock review needed"
          : order.status === "Pending"
            ? "Pending payment"
            : order.status,
        "h2",
      );
      if (adminView) {
        line(order.user?.email);
        const d = order.delivery;
        if (d?.name) line([d.name, d.phone, d.address, d.pin].join(", "));
        if (order.paymentId) line(order.paymentId);
      }
      for (const i of order.items) line(i.name + " × " + i.quantity);
      line("₹" + order.total.toLocaleString("en-IN"), "strong");
      const next = {
        Paid: "Processing",
        Processing: "Shipped",
        Shipped: "Delivered",
      }[order.status];
      if (adminView && next && order.paidAt) {
        const button = document.createElement("button");
        button.textContent = "Mark as " + next;
        button.onclick = async () => {
          button.disabled = true;
          try {
            await orders("/admin/orders/" + order._id, {
              method: "PUT",
              body: JSON.stringify({ status: next }),
            });
            await loadOrders();
          } catch (e) {
            button.disabled = false;
            alert(e.message);
          }
        };
        card.append(button);
      }
      container.append(card);
    }
  } catch (e) {
    container.textContent = e.message;
  }
}
loadOrders();
