// Draft policies stay admin-only. Confirmations use a shared plain-text template.
const TestOrder = require("./models/test-order");
const sections = [
  {
    title: "Shipping and delivery",
    copy: "We deliver within India. We aim to dispatch orders in 2–3 business days. Estimated delivery takes 5–10 business days. Shipping costs ₹150 for an item subtotal below ₹2,499 and is free from ₹2,499. We calculate this threshold before discounts. Your bag shows the shipping charge and total before payment. After ordering, sign in to My orders to check the status. If your order is delayed, contact us with the order number.",
    review:
      "Provisional timing. Confirm whether the 5–10 business days start at order confirmation or dispatch. Check PIN code coverage, holiday delays, tracking and express service.",
  },
  {
    title: "Cancellations, returns and refunds",
    copy: "You can cancel before dispatch. To request a return or exchange, contact us within 7 days of delivery. Include your order number and the item concerned. We process refunds within 5–7 business days after approval. If an item is damaged, incorrect, defective, different from its description or late, describe the problem so we can review the appropriate remedy. Please ask for return instructions before posting an item. Never send a PIN, OTP or full card number. This policy does not limit your statutory rights.",
    review:
      "Provisional terms. Confirm the return conditions, return address, who pays postage, warranty coverage and refund method. Review remedies for faulty or late deliveries separately.",
  },
  {
    title: "Privacy",
    copy: "We use your name and email to manage your account. We store a password hash for sign-in. Your browser stores your session, profile, wishlist and bag on this device. For purchases, we use your contact details, shipping address and order history to fulfil orders and respond to questions. Razorpay processes payments. We record payment references, amounts and status. Netlify hosts the site and MongoDB Atlas stores account and order data. Contact us about access, correction or deletion requests.",
    review:
      "Confirm the business responsible for the data, privacy contact, delivery partners, external resources, data sharing and retention periods. Check what must be kept for accounting and how requests will be handled.",
  },
  {
    title: "Terms of sale",
    copy: "Prices are shown in Indian rupees. Review your items, discounts, shipping and final total before paying. Adding an item to your bag does not reserve it. We check prices and stock again at checkout. If payment succeeds but stock is unavailable, My orders will show that the order needs review. Please contact us with your order number before trying to pay again.",
    review:
      "Confirm the seller’s legal name and address, customer support and grievance contacts, applicable taxes, when orders are accepted and the process for resolving paid orders awaiting stock review.",
  },
];

function confirmation(order) {
  if (
    !order?.paidAt ||
    !order.paymentId ||
    !["Paid", "Processing", "Shipped", "Delivered"].includes(order.status)
  )
    return null;
  const money = (n) => "₹" + n.toLocaleString("en-IN");
  const subtotal = order.items.reduce((n, i) => n + i.quantity * i.price, 0);
  if (subtotal + order.shipping - order.discount !== order.total) return null;
  const lines = order.items.map(
    (i) =>
      i.name.replace(/[\r\n]+/g, " ") +
      " × " +
      i.quantity +
      "   " +
      money(i.price * i.quantity),
  );
  return {
    subject: "Vasundhara · Order #" + order._id + " confirmed",
    body: [
      "Thank you for shopping with Vasundhara. We received your payment of " +
        money(order.total) +
        ".",
      "",
      ...lines,
      "",
      "Subtotal   " + money(subtotal),
      ...(order.discount ? ["Discount   −" + money(order.discount)] : []),
      "Shipping   " + (order.shipping ? money(order.shipping) : "Free"),
      "Total paid   " + money(order.total),
      "",
      "Sign in to Vasundhara and open My orders for updates. For help, use the Contact page and include your order number.",
      "",
      "Vasundhara",
    ].join("\n"),
  };
}

async function launchPreview() {
  const order = await TestOrder.findOne({
    status: "Paid",
    paidAt: { $ne: null },
    webhookVerifiedAt: { $ne: null },
  })
    .sort({ paidAt: -1 })
    .select(
      "_id items.name items.price items.quantity shipping discount total status paymentId paidAt receiptStatus",
    )
    .lean();
  return {
    sections,
    email: confirmation(order),
    testReceiptStatus: order?.receiptStatus || "off",
  };
}
module.exports = { launchPreview, confirmation };
