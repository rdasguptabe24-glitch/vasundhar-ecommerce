const { queueConfirmation } = require("./receipt-mail");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Product = require("./models/product");
const TestOrder = require("./models/test-order");

function check(ok, message = "Invalid request", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { httpStatus: status });
}
function signed(body, signature, key) {
  if (
    !key ||
    typeof signature !== "string" ||
    !/^[a-f0-9]{64}$/.test(signature)
  )
    return false;
  return crypto.timingSafeEqual(
    crypto.createHmac("sha256", key).update(body).digest(),
    Buffer.from(signature, "hex"),
  );
}
async function quote({ items, delivery, promo }) {
  check(
    Array.isArray(items) && items.length > 0 && items.length <= 50,
    "Choose between 1 and 50 products.",
  );
  for (const field of ["name", "phone", "address", "pin"]) {
    const value = delivery?.[field];
    check(
      typeof value === "string" &&
        value.trim().length > 0 &&
        value.length <= 300,
      "Complete the delivery details.",
    );
  }
  check(
    /^\d{10}$/.test(delivery.phone) && /^[1-9]\d{5}$/.test(delivery.pin),
    "Enter an Indian mobile number and PIN code.",
  );
  const ids = new Set();
  for (const item of items) {
    check(
      typeof item?.id === "string" &&
        /^[a-f0-9]{24}$/.test(item.id) &&
        !ids.has(item.id),
      "Remove invalid or duplicate items from the bag.",
    );
    check(
      Number.isInteger(item.quantity) &&
        item.quantity >= 1 &&
        item.quantity <= 99,
      "Invalid quantity.",
    );
    ids.add(item.id);
  }
  const products = await Product.find({ _id: { $in: [...ids] } });
  let subtotal = 0;
  const lines = items.map(({ id, quantity }) => {
    const p = products.find((p) => p.id === id);
    check(
      p && p.stock >= quantity,
      "Stock changed. Please update your bag.",
      409,
    );
    check(
      Number.isSafeInteger(p.price) && p.price > 0,
      "Price unavailable.",
      409,
    );
    subtotal += p.price * quantity;
    return {
      product: p._id,
      name: p.name,
      image: p.image,
      price: p.price,
      quantity,
    };
  });
  check(!promo || promo === "ELEGANCE10", "Invalid discount code.");
  const shipping = subtotal >= 2499 ? 0 : 150,
    discount = promo ? Math.round(subtotal / 10) : 0;
  const total = subtotal + shipping - discount;
  check(Number.isSafeInteger(total * 100) && total > 0);
  return { items: lines, delivery, shipping, discount, total };
}

// Both the browser callback and the provider webhook can arrive first.
async function settle(gatewayId, payment, user, OrderModel) {
  return mongoose.connection.transaction(async (session) => {
    const order = await OrderModel.findOne({
      gatewayId,
      ...(user ? { user } : {}),
    }).session(session);
    check(order, "Checkout not found.", 404);
    check(
      payment.order_id === gatewayId &&
        payment.currency === "INR" &&
        payment.amount === order.total * 100 &&
        payment.status === "captured" &&
        payment.id,
      "Payment awaiting confirmation.",
      409,
    );
    if (order.paymentId) {
      check(order.paymentId === payment.id, "Payment mismatch.", 409);
      return order;
    }
    if (OrderModel === TestOrder) {
      order.status = "Paid";
      order.paymentId = payment.id;
      order.paidAt = new Date();
      queueConfirmation(order, true);
      return order.save({ session });
    }
    const products = await Product.find({
      _id: { $in: order.items.map((i) => i.product) },
    }).session(session);
    const available = order.items.every((i) =>
      products.some((p) => p._id.equals(i.product) && p.stock >= i.quantity),
    );
    // Never partially fulfil a paid order if a concurrent purchase took the last item.
    if (available) {
      for (const i of order.items)
        await Product.updateOne(
          { _id: i.product },
          { $inc: { stock: -i.quantity } },
          { session },
        );
    }
    order.status = available ? "Paid" : "Review";
    order.paymentId = payment.id;
    order.paidAt = new Date();
    queueConfirmation(order, false);
    return order.save({ session });
  });
}
module.exports = { quote, check, signed, settle };
