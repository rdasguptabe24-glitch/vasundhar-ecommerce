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
        if (order.receiptStatus)
          line("Confirmation email · " + order.receiptStatus);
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

async function showLaunchReview() {
  const section = document.getElementById("preview");
  if (!section) return;
  const content = document.getElementById("previewContent");
  function add(parent, tag, value, style) {
    const node = document.createElement(tag);
    node.textContent = value;
    if (style) node.className = style;
    parent.append(node);
    return node;
  }
  try {
    const { email, sections, mailMode, testReceiptStatus } = await orders(
      "/admin/launch-preview",
    );
    const panel = document.createElement("details");
    panel.open = true;
    add(panel, "summary", "Order confirmation email");
    add(
      panel,
      "p",
      mailMode === "test"
        ? "Test emails go only to the configured owner inbox."
        : mailMode === "live"
          ? "Customer email sending is enabled."
          : "Automatic sending is off.",
    );
    if (email) {
      if (testReceiptStatus && testReceiptStatus !== "off")
        add(panel, "p", "Last verified test email · " + testReceiptStatus);
      add(
        panel,
        "p",
        "Preview from a verified test payment. No shipment or real charge.",
        "review-note",
      );
      add(panel, "h3", email.subject);
      add(panel, "p", email.body, "email-copy");
    } else {
      add(panel, "p", "No verified test receipt is available yet.");
    }
    content.append(panel);
    for (const policy of sections) {
      const block = document.createElement("details");
      add(block, "summary", policy.title);
      add(block, "p", policy.copy);
      add(block, "h3", "Before publishing");
      add(block, "p", policy.review, "review-note");
      content.append(block);
    }
    section.hidden = false;
    if (location.hash === "#preview") section.scrollIntoView();
  } catch (error) {
    if (location.hash === "#preview") {
      content.textContent = error.message;
      section.hidden = false;
    }
  }
}
if (adminView) showLaunchReview();
