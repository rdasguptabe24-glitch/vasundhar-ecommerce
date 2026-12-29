const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const crypto = require("node:crypto");
const User = require("../models/user");
const Product = require("../models/product");
const Order = require("../models/order");
process.env.ORDER_EMAIL_MODE = "off";
process.env.JWT_SECRET = crypto.randomUUID();
process.env.RAZORPAY_KEY_SECRET = "test-signing";
process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook";
const createApp = require("../server");
let db, server, url, token, other, admin, product, checkout;
let seq = 0;
const payments = new Map();
const gateway = {
  orders: { create: async (options) => ({ ...options, id: "order_" + ++seq }) },
  payments: { fetch: async (id) => payments.get(id) },
};
async function request(
  path,
  status,
  body,
  who = token,
  method = body ? "POST" : "GET",
  headers = {},
) {
  const res = await fetch(url + path, {
    method,
    headers: {
      Authorization: "Bearer " + who,
      "Content-Type": "application/json",
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
  const raw = await res.text();
  assert.equal(res.status, status, path + " " + raw.slice(0, 120));
  return res.headers.get("content-type")?.includes("application/json")
    ? JSON.parse(raw)
    : raw;
}
before(async () => {
  db = await MongoMemoryReplSet.create({
    binary: { version: "7.0.24" },
    replSet: {
      args: [
        "--nounixsocket",
        "--wiredTigerCacheSizeGB",
        "0.3",
        "--setParameter",
        "diagnosticDataCollectionEnabled=false",
      ],
    },
  });
  await mongoose.connect(db.getUri());
  await Promise.all([User.init(), Order.init()]);
  server = createApp(gateway, false).listen(0);
  url = "http://127.0.0.1:" + server.address().port;
  async function account(name) {
    const details = {
      name,
      email: name + "@example.com",
      password: "testPassword",
    };
    const result = await request("/signup", 201, details);
    assert.deepEqual(Object.keys(result), ["message"]);
    if (name === "admin")
      await User.updateOne({ email: details.email }, { role: "admin" });
    return (await request("/login", 200, details)).token;
  }
  token = await account("buyer");
  other = await account("other");
  admin = await account("admin");
  product = await request(
    "/products",
    201,
    {
      name: "Silk",
      category: "Saree",
      stock: 1,
      image: "test.jpg",
      price: 1200,
    },
    admin,
  );
  checkout = {
    delivery: {
      name: "Buyer",
      address: "Test street",
      pin: "799001",
      phone: "9000000000",
    },
    items: [{ id: product._id, quantity: 1 }],
    total: 1230,
    promo: "ELEGANCE10",
  };
});
after(async () => {
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
});
test("store sessions require a Bearer header and support sign-in renewal", async () => {
  await request("/orders", 401, null, token, "GET", { Authorization: "" });
  await request("/orders", 401, null, token, "GET", {
    Authorization: "Basic " + token,
  });
  const fresh = await request("/login", 200, {
    email: "buyer@example.com",
    password: "testPassword",
  });
  await request("/orders", 200, null, fresh.token);
  await request("/admin/orders", 403, null, fresh.token);
});

function checkSummary(order) {
  assert.deepEqual(Object.keys(order).sort(), [
    "_id",
    "createdAt",
    "items",
    "status",
    "total",
  ]);
  assert.deepEqual(Object.keys(order.items[0]).sort(), ["name", "quantity"]);
  assert.equal(order.items[0].name, "Silk");
  assert.equal(order.total, 1230);
}

test("only storefront assets are exposed", async () => {
  assert.match(await request("/", 200), /Vasundhara/);
  await request("/backend/server.js", 404);
  await request("/.env", 404);
  await request("/admin/orders", 403);
  await request("/upload", 403, {});
  await request("/orders", 404, { total: 0 });
  await request("/create-order", 401, checkout, "invalid");
});
test("reject stale totals, unavailable stock, invalid quantities and duplicate lines", async () => {
  await request("/create-order", 409, { ...checkout, total: 1 });
  for (const quantity of [-1, 0, 1.2, 2])
    await request("/create-order", quantity === 2 ? 409 : 400, {
      ...checkout,
      items: [{ id: product._id, quantity }],
    });
  await request("/create-order", 400, {
    ...checkout,
    items: checkout.items.concat(checkout.items),
  });
});
function sign(data, key) {
  return crypto.createHmac("sha256", key).update(data).digest("hex");
}
test("admin test checkout isolates signed webhook and callback from sales and inventory", async () => {
  const original = url;
  const mail = [];
  process.env.ORDER_EMAIL_MODE = "test";
  process.env.ORDER_TEST_INBOX = "owner@example.org";
  process.env.RESEND_API_KEY = "fixture";
  const sandbox = createApp(gateway, true, async (endpoint, options) => {
    mail.push({ endpoint, options });
    if (mail.length === 2) throw new Error("Simulated outage");
    return { ok: true, json: async () => ({ id: "stub" }) };
  }).listen(0);
  url = "http://127.0.0.1:" + sandbox.address().port;
  try {
    assert.equal((await request("/health", 200)).paymentMode, "test");
    await request("/create-order", 403, checkout);
    await request("/verify-payment", 403, {});
    const { order } = await request("/create-order", 200, checkout, admin);
    const payment = {
      id: "pay_test",
      order_id: order.id,
      status: "captured",
      amount: order.amount,
      currency: "INR",
    };
    payments.set(payment.id, payment);
    const event = {
      event: "payment.captured",
      payload: { payment: { entity: payment } },
    };
    const TestOrder = require("../models/test-order");
    const readOrder = () => TestOrder.findOne({ gatewayId: order.id });
    const preview = () => request("/admin/launch-preview", 200, null, admin);
    await request("/admin/launch-preview", 401, null, "invalid");
    await request("/admin/launch-preview", 403);
    assert.equal((await preview()).email, null);
    const callback = {
      razorpay_order_id: order.id,
      razorpay_payment_id: payment.id,
      razorpay_signature: sign(
        order.id + "|" + payment.id,
        process.env.RAZORPAY_KEY_SECRET,
      ),
    };
    payments.set(payment.id, { ...payment, status: "failed" });
    await request("/verify-payment", 409, callback, admin);
    assert.equal((await readOrder()).status, "Pending");
    assert.equal(mail.length, 0);
    payments.set(payment.id, payment);
    await request("/verify-payment", 200, callback, admin);
    await request("/webhooks/razorpay", 400, event);
    assert.equal((await readOrder()).webhookVerifiedAt, undefined);
    assert.equal((await preview()).email, null);
    const deliver = () =>
      request("/webhooks/razorpay", 200, event, null, "POST", {
        "x-razorpay-signature": sign(
          JSON.stringify(event),
          process.env.RAZORPAY_WEBHOOK_SECRET,
        ),
      });
    await deliver();
    const first = await readOrder();
    assert.equal(first.status, "Paid");
    const { email, sections } = await preview();
    assert.equal(sections.length, 4);
    assert.match(email.body, /₹1,230/);
    assert.equal(JSON.stringify(email).includes(payment.id), false);
    assert.equal(
      JSON.stringify(email).includes(checkout.delivery.phone),
      false,
    );
    assert.equal(first.delivery?.phone, undefined);
    assert.equal(first.delivery?.address, undefined);
    assert.ok(first.webhookVerifiedAt instanceof Date);
    await deliver();
    assert.deepEqual(
      (await readOrder()).webhookVerifiedAt,
      first.webhookVerifiedAt,
    );
    assert.equal(mail.length, 1);
    assert.equal(first.receiptStatus, "accepted");
    assert.equal(mail[0].endpoint, "https://api.resend.com/emails");
    const message = JSON.parse(mail[0].options.body);
    assert.deepEqual(message.to, ["owner@example.org"]);
    assert.match(message.subject, /^\[TEST\]/);
    assert.ok(!message.text.includes(checkout.delivery.phone));
    const { order: second } = await request(
      "/create-order",
      200,
      checkout,
      admin,
    );
    event.payload.payment.entity = {
      ...payment,
      id: "pay_webhookonly",
      order_id: second.id,
    };
    await deliver();
    const webhookOnly = await TestOrder.findOne({ gatewayId: second.id });
    assert.equal(webhookOnly.status, "Paid");
    assert.equal(webhookOnly.receiptStatus, "failed");
    await deliver();
    assert.equal(mail.length, 3);
    assert.equal(
      mail[1].options.headers["Idempotency-Key"],
      mail[2].options.headers["Idempotency-Key"],
    );
    assert.equal((await preview()).testReceiptStatus, "accepted");
    assert.ok(webhookOnly.webhookVerifiedAt instanceof Date);
    assert.equal(await Order.countDocuments(), 0);
    assert.equal((await Product.findById(product._id)).stock, 1);
  } finally {
    process.env.ORDER_EMAIL_MODE = "off";
    sandbox.close();
    url = original;
  }
});
test("verify ownership, captured amount, replay, inventory race and fulfilment", async () => {
  const orders = [];
  for (let i = 0; i < 2; i++) {
    const { order } = await request("/create-order", 200, checkout);
    assert.equal(order.amount, 123000);
    orders.push(order);
  }
  assert.equal((await request("/orders", 200, null, other)).length, 0);
  for (const [index, order] of orders.entries()) {
    const id = "pay_" + index;
    const payment = {
      id,
      order_id: order.id,
      status: "captured",
      amount: order.amount,
      currency: "INR",
    };
    const body = {
      razorpay_order_id: order.id,
      razorpay_payment_id: id,
      razorpay_signature: sign(
        order.id + "|" + id,
        process.env.RAZORPAY_KEY_SECRET,
      ),
      items: [],
    };
    await request("/verify-payment", 400, {
      ...body,
      razorpay_signature: "bad",
    });
    await request("/verify-payment", 404, body, other);
    payments.set(id, { ...payment, amount: 1 });
    await request("/verify-payment", 409, body);
    payments.set(id, { ...payment, status: "authorized" });
    await request("/verify-payment", 409, body);
    payments.set(id, payment);
    const event = {
      event: "payment.captured",
      payload: { payment: { entity: payment } },
    };
    await request("/webhooks/razorpay", 400, event);
    const [result] = await Promise.all([
      request("/verify-payment", 200, body),
      request("/webhooks/razorpay", 200, event, token, "POST", {
        "x-razorpay-signature": sign(
          JSON.stringify(event),
          process.env.RAZORPAY_WEBHOOK_SECRET,
        ),
      }),
    ]);
    assert.equal(result.order.status, index ? "Review" : "Paid");
    assert.equal(result.order.items[0].name, "Silk");
    checkSummary(result.order);
    const history = await request("/orders", 200);
    checkSummary(history.find((row) => row._id === result.order._id));
    assert.equal((await Product.findById(product._id)).stock, 0);
    if (!index) {
      const path = "/admin/orders/" + result.order._id;
      await request(path, 409, { status: "Delivered" }, admin, "PUT");
      await request(path, 200, { status: "Processing" }, admin, "PUT");
      await request("/verify-payment", 200, body);
      assert.equal(
        (await Order.findById(result.order._id)).status,
        "Processing",
      );
    }
  }
  assert.equal(await Order.countDocuments(), 2);
  const dashboard = await request("/admin/dashboard", 200, null, admin);
  assert.deepEqual(dashboard, {
    products: 1,
    orders: 2,
    pending: 0,
    revenue: 2460,
  });
  const rows = await request("/admin/orders", 200, null, admin);
  const paid = rows.find((row) => row.status === "Processing");
  const review = rows.find((row) => row.status === "Review");
  assert.ok(paid && review);
  assert.equal(paid.user.password, undefined);
  assert.equal(paid.delivery.address, checkout.delivery.address);
  assert.equal(paid.paymentId, "pay_0");
  await request(
    "/admin/orders/" + review._id,
    409,
    { status: "Processing" },
    admin,
    "PUT",
  );
  for (const status of ["Shipped", "Delivered"]) {
    await request("/admin/orders/" + paid._id, 200, { status }, admin, "PUT");
    const mine = await request("/orders/my", 200);
    const summary = mine.find((row) => row._id === paid._id);
    checkSummary(summary);
    assert.equal(summary.status, status);
  }
  assert.deepEqual(await request("/orders/my", 200, null, other), []);
});
test("admin uploads persist as WebP and stock edits detect stale values", async () => {
  const form = new FormData();
  form.append(
    "image",
    new Blob([require("node:fs").readFileSync("../images/VASUNDHARA.jpeg")]),
    "logo.jpeg",
  );
  const response = await fetch(url + "/upload", {
    method: "POST",
    body: form,
    headers: { Authorization: "Bearer " + admin },
  });
  assert.equal(response.status, 200);
  const { filename } = await response.json();
  assert.equal(
    (await fetch(url + "/uploads/" + filename)).headers.get("content-type"),
    "image/webp",
  );
  const original = await request(
    "/products",
    201,
    {
      name: "Cotton",
      category: "Saree",
      stock: 0,
      image: filename,
      price: 900,
    },
    admin,
  );
  const path = "/products/" + original._id;
  await request(path, 409, { ...original, previousStock: 1 }, admin, "PUT");
  await request(path, 200, { ...original, previousStock: 0 }, admin, "PUT");
  await request(path, 200, null, admin, "DELETE");
  await request(path, 404);
});

test("live mail uses the order owner, claims once and never backfills past orders", async () => {
  const {
    sendConfirmation,
    queueConfirmation,
    mailMode,
  } = require("../receipt-mail");
  const user = await User.findOne({ email: "buyer@example.com" });
  const order = new Order({
    user: user._id,
    status: "Paid",
    paidAt: new Date(),
    paymentId: "fixture",
    total: 2500,
    shipping: 0,
    discount: 0,
    items: [{ name: "Saree", quantity: 1, price: 2500 }],
  });
  queueConfirmation(order, false);
  assert.equal(order.receiptStatus, undefined);
  assert.equal(mailMode(false, {}), "off");
  process.env.ORDER_EMAIL_MODE = "live";
  process.env.RESEND_API_KEY = "fixture";
  process.env.RAZORPAY_KEY_ID = "rzp_live_fixture";
  process.env.RAZORPAY_LIVE_ENABLED = "true";
  process.env.ORDER_EMAIL_FROM = "onboarding@resend.dev";
  assert.equal(mailMode(false), "off");
  process.env.ORDER_EMAIL_FROM = "shop@example.org";
  assert.equal(mailMode(true), "off");
  const calls = [];
  const mock = async (_, opts) => {
    calls.push(JSON.parse(opts.body));
    return { ok: true, json: async () => ({ id: "fake" }) };
  };
  try {
    await sendConfirmation(order, Order, mock);
    order.status = "Review";
    queueConfirmation(order, false);
    assert.equal(order.receiptStatus, undefined);
    order.status = "Paid";
    queueConfirmation(order, false);
    await order.save();
    await Promise.all([
      sendConfirmation(order, Order, mock),
      sendConfirmation(order, Order, mock),
    ]);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].to, [user.email]);
    assert.equal((await Order.findById(order.id)).receiptStatus, "accepted");
    await Order.updateOne(
      { _id: order.id },
      { receiptStatus: "failed", paidAt: new Date(Date.now() - 86400000) },
    );
    await sendConfirmation(order, Order, mock);
    assert.equal(calls.length, 1);
  } finally {
    process.env.ORDER_EMAIL_MODE = "off";
  }
});
