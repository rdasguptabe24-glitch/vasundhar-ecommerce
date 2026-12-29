require("dotenv").config();
const express = require("express");
const path = require("node:path");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const sharp = require("sharp");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const Razorpay = require("razorpay");
const Product = require("./models/product");
const User = require("./models/user");
const Order = require("./models/order");
const TestOrder = require("./models/test-order");
const auth = require("./middleware/auth");
const admin = require("./middleware/admin");
const { mailMode, sendConfirmation } = require("./receipt-mail");
const { launchPreview } = require("./launch-preview");
const { check, signed, quote, settle } = require("./checkout");
const Image = mongoose.model("Image", { _id: String, data: Buffer });
const root = path.resolve(__dirname, "..");
const route = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res)).catch(next);
// Keep customer responses independent of private fulfilment and payment fields.
function customerOrder({ _id, createdAt, status, total, items }) {
  return {
    _id,
    createdAt,
    status,
    total,
    items: (items ?? []).map(({ name, quantity }) => ({ name, quantity })),
  };
}
const text = (s, max = 120) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= max;
const {
  JWT_SECRET,
  MONGO_URI,
  RAZORPAY_KEY_ID: key,
  RAZORPAY_KEY_SECRET: secret,
  RAZORPAY_WEBHOOK_SECRET: webhook,
} = process.env;
const testKey = key?.startsWith("rzp_test_");
const enabled =
  testKey ||
  (key?.startsWith("rzp_live_") &&
    process.env.RAZORPAY_LIVE_ENABLED === "true");
function createApp(
  gateway = enabled && secret && webhook
    ? new Razorpay({ key_id: key, key_secret: secret })
    : null,
  testMode = testKey,
  transport = fetch,
) {
  const CheckoutOrder = testMode ? TestOrder : Order;
  const checkoutAccess = testMode ? admin : (req, res, next) => next();
  const app = express();
  // Avoid collisions between HTML page names and API routes on static hosts.
  app.use((req, res, next) => {
    if (req.url.startsWith("/api/")) req.url = req.url.slice(4);
    next();
  });
  if (process.env.TRUST_PROXY_HOPS)
    app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
  app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
      contentSecurityPolicy: {
        directives: {
          "script-src": ["'self'", "https://checkout.razorpay.com"],
          "frame-src": ["https://*.razorpay.com"],
          "connect-src": ["'self'", "https://*.razorpay.com"],
          "img-src": ["'self'", "data:", "https://*.razorpay.com"],
          "upgrade-insecure-requests":
            process.env.NODE_ENV === "production" ? [] : null,
        },
      },
    }),
  );
  app.get("/health", (_, res) =>
    res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
      connected: mongoose.connection.readyState === 1,
      checkout: Boolean(gateway),
      ...(gateway
        ? { paymentMode: testMode ? "test" : "live" }
        : key
          ? { paymentMode: testKey ? "incomplete" : "blocked" }
          : {}),
    }),
  );
  for (const dir of ["css", "images", "js", "uploads"])
    app.use(
      "/" + dir,
      express.static(path.join(dir === "uploads" ? __dirname : root, dir), {
        index: false,
      }),
    );
  app.get("/", (_, res) => res.sendFile(path.join(root, "index.html")));
  app.get(/^\/[a-z-]+\.html$/, (req, res) =>
    res.sendFile(path.join(root, req.path)),
  );
  app.get(
    "/uploads/:name",
    route(async (req, res) => {
      const image = await Image.findById(req.params.name);
      check(image, "Image not found", 404);
      res.type("webp").send(image.data);
    }),
  );
  app.post(
    "/webhooks/razorpay",
    express.raw({ type: "application/json" }),
    route(async (req, res) => {
      check(
        Buffer.isBuffer(req.body) &&
          signed(req.body, req.get("x-razorpay-signature"), webhook),
        "Invalid webhook",
        400,
      );
      const event = JSON.parse(req.body);
      if (event.event === "payment.captured") {
        const p = event.payload.payment.entity;
        check(typeof p.order_id === "string");
        check(gateway, "Checkout disabled.", 503);
        const settled = await settle(p.order_id, p, undefined, CheckoutOrder);
        // Only signed capture events can set this marker, even if the browser settled first.
        if (testMode)
          await TestOrder.updateOne(
            { _id: settled._id, paymentId: p.id },
            { $min: { webhookVerifiedAt: new Date() } },
          );
        await sendConfirmation(settled, CheckoutOrder, transport);
      }
      res.sendStatus(200);
    }),
  );
  app.use(express.json({ limit: "32kb" }));
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(
    ["/login", "/admin-reset", "/signup", "/create-order", "/upload"],
    rateLimit({
      windowMs: 60000,
      limit: 20,
      message: { message: "Please wait a minute before retrying." },
    }),
  );
  app.param("id", (req, res, next) =>
    mongoose.isObjectIdOrHexString(req.params.id)
      ? next()
      : res.status(400).json({ message: "Invalid ID" }),
  );
  app.get(
    "/products",
    route(async (req, res) => res.json(await Product.find().sort({ _id: -1 }))),
  );
  app.get(
    "/products/:id",
    route(async (req, res) => {
      const product = await Product.findById(req.params.id);
      check(product, "Product not found", 404);
      res.json(product);
    }),
  );
  const upload = multer({
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
  });
  app.post(
    "/upload",
    auth,
    admin,
    upload.single("image"),
    route(async (req, res) => {
      check(req.file, "Choose an image");
      let data;
      try {
        const image = sharp(req.file.buffer, { limitInputPixels: 25000000 });
        check(
          ["jpeg", "png", "webp"].includes((await image.metadata()).format),
        );
        data = await image
          .rotate()
          .resize({ width: 1600, withoutEnlargement: true })
          .webp()
          .toBuffer();
      } catch {
        check(false, "Choose a valid JPEG, PNG or WebP image.");
      }
      const filename = crypto.randomUUID() + ".webp";
      await Image.create({ _id: filename, data });
      res.json({ filename });
    }),
  );
  function productFields({
    name,
    category,
    image,
    description = "",
    price,
    stock,
  }) {
    check(
      text(name) &&
        text(category) &&
        text(image) &&
        /^[\w -]+\.(png|jpe?g|webp)$/i.test(image) &&
        typeof description === "string" &&
        description.length <= 4000,
      "Check the product details and image.",
    );
    check(
      Number.isSafeInteger(price) &&
        price > 0 &&
        Number.isSafeInteger(stock) &&
        stock >= 0,
      "Enter whole rupees and a non-negative stock count.",
    );
    return {
      name: name.trim(),
      category: category.trim(),
      image,
      description,
      price,
      stock,
    };
  }
  app.post(
    "/products",
    auth,
    admin,
    route(async (req, res) =>
      res.status(201).json(await Product.create(productFields(req.body))),
    ),
  );
  app.put(
    "/products/:id",
    auth,
    admin,
    route(async (req, res) => {
      check(
        Number.isSafeInteger(req.body.previousStock),
        "Refresh the product before editing.",
      );
      const updated = await Product.findOneAndUpdate(
        { _id: req.params.id, stock: req.body.previousStock },
        productFields(req.body),
        { returnDocument: "after", runValidators: true },
      );
      check(updated, "Product changed. Refresh before editing.", 409);
      res.json(updated);
    }),
  );
  app.delete(
    "/products/:id",
    auth,
    admin,
    route(async (req, res) => {
      check(
        await Product.findByIdAndDelete(req.params.id),
        "Product not found",
        404,
      );
      res.json({ message: "Product deleted" });
    }),
  );
  function credentials({ email, password }) {
    check(
      text(email, 254) &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
        text(password, 256),
      "Enter a valid email and password.",
    );
    return email.trim().toLowerCase();
  }
  app.post(
    "/signup",
    route(async (req, res) => {
      const email = credentials(req.body),
        { name, password } = req.body;
      check(
        text(name) && password.length >= 8 && Buffer.byteLength(password) <= 72,
        "Enter a name and a password of at least 8 characters and at most 72 bytes.",
      );
      check(
        !(await User.exists({ email }).collation({
          locale: "en",
          strength: 2,
        })),
        "Account already exists.",
        409,
      );
      await User.create({
        name: name.trim(),
        email,
        password: await bcrypt.hash(password, 12),
      });
      res.status(201).json({ message: "Account created" });
    }),
  );
  // The browser keeps the nonce. The operator approves only its email-bound digest in Netlify.
  app.post(
    "/admin-reset",
    route(async (req, res) => {
      const email = credentials(req.body);
      const { password, issued, nonce } = req.body;
      const denied =
        "Reset unavailable. Check your email, approval and published deploy, or start again.";
      const approval = process.env.ADMIN_RESET_APPROVAL;
      const age = Date.now() - issued;
      check(
        /^[a-f0-9]{64}$/.test(approval || "") &&
          typeof nonce === "string" &&
          /^[a-f0-9]{64}$/.test(nonce) &&
          Number.isSafeInteger(issued) &&
          age >= 0 &&
          age < 1800000,
        denied,
        403,
      );
      const digest = crypto
        .createHash("sha256")
        .update(JSON.stringify(["admin-reset-v1", email, issued, nonce]))
        .digest();
      check(
        crypto.timingSafeEqual(digest, Buffer.from(approval, "hex")),
        denied,
        403,
      );
      check(
        password.trim().length >= 15 && Buffer.byteLength(password) <= 72,
        "Use at least 15 characters and at most 72 bytes.",
      );
      const result = await User.updateOne(
        { email, role: "admin", usedResetApprovals: { $ne: approval } },
        {
          $set: { password: await bcrypt.hash(password, 12) },
          $inc: { sessionVersion: 1 },
          $addToSet: { usedResetApprovals: approval },
        },
      );
      check(result.modifiedCount === 1, denied, 403);
      res.json({ message: "Password changed. Sign in again." });
    }),
  );
  app.post(
    "/login",
    route(async (req, res) => {
      const email = credentials(req.body);
      const user = await User.findOne({ email }).collation({
        locale: "en",
        strength: 2,
      });
      check(
        user && (await bcrypt.compare(req.body.password, user.password)),
        "Invalid email or password",
        401,
      );
      const { id, name, role } = user;
      res.json({
        token: jwt.sign(
          { id, role, version: user.sessionVersion },
          JWT_SECRET,
          { algorithm: "HS256", expiresIn: "1d" },
        ),
        user: { id, name, email: user.email, role },
      });
    }),
  );
  app.get(
    ["/orders", "/orders/my"],
    auth,
    route(async (req, res) =>
      res.json(
        (
          await Order.find({ user: req.user.id })
            .select("_id createdAt status total items.name items.quantity")
            .sort({ createdAt: -1 })
            .lean()
        ).map(customerOrder),
      ),
    ),
  );
  app.get(
    "/admin/launch-preview",
    auth,
    admin,
    route(async (_, res) =>
      res.json({ ...(await launchPreview()), mailMode: mailMode(testMode) }),
    ),
  );
  app.get(
    "/admin/orders",
    auth,
    admin,
    route(async (req, res) =>
      res.json(
        await Order.find()
          .sort({ createdAt: -1 })
          .populate("user", "name email"),
      ),
    ),
  );
  app.put(
    "/admin/orders/:id",
    auth,
    admin,
    route(async (req, res) => {
      const { status } = req.body;
      const previous = {
        Processing: "Paid",
        Shipped: "Processing",
        Delivered: "Shipped",
      };
      check(
        typeof status === "string" && Object.hasOwn(previous, status),
        "Invalid status",
      );
      const order = await Order.findOneAndUpdate(
        { _id: req.params.id, status: previous[status], paidAt: { $ne: null } },
        { status },
        { returnDocument: "after", runValidators: true },
      );
      check(order, "Check the payment and current order status.", 409);
      res.json(order);
    }),
  );
  app.get(
    "/admin/dashboard",
    auth,
    admin,
    route(async (req, res) => {
      const [products, orders, pending, revenue] = await Promise.all([
        Product.countDocuments(),
        Order.countDocuments(),
        Order.countDocuments({ status: "Pending" }),
        Order.aggregate([
          { $match: { paidAt: { $ne: null } } },
          { $group: { _id: null, total: { $sum: "$total" } } },
        ]),
      ]);
      res.json({ products, orders, pending, revenue: revenue[0]?.total || 0 });
    }),
  );
  app.post(
    "/create-order",
    auth,
    checkoutAccess,
    route(async (req, res) => {
      check(gateway, "Online checkout is temporarily unavailable.", 503);
      const snapshot = await quote(req.body);
      check(
        snapshot.total === req.body.total,
        "Price changed. Refresh your bag before paying.",
        409,
      );
      const order = await gateway.orders.create({
        amount: snapshot.total * 100,
        currency: "INR",
        receipt: crypto.randomUUID(),
      });
      // Test checkout validates the form but needs no contact or delivery data in storage.
      if (testMode) delete snapshot.delivery;
      await CheckoutOrder.create({
        ...snapshot,
        user: req.user.id,
        gatewayId: order.id,
      });
      res.json({ key, order });
    }),
  );
  app.post(
    "/verify-payment",
    auth,
    checkoutAccess,
    route(async (req, res) => {
      check(gateway, "Payment verification unavailable.", 503);
      const {
        razorpay_order_id: id,
        razorpay_payment_id: pid,
        razorpay_signature: sig,
      } = req.body;
      check(
        typeof id === "string" &&
          typeof pid === "string" &&
          /^pay_[a-zA-Z0-9]+$/.test(pid) &&
          signed(id + "|" + pid, sig, secret),
        "Invalid payment signature.",
      );
      check(
        await CheckoutOrder.exists({ user: req.user.id, gatewayId: id }),
        "Checkout not found",
        404,
      );
      const payment = await gateway.payments.fetch(pid);
      check(payment.id === pid);
      const order = await settle(id, payment, req.user.id, CheckoutOrder);
      await sendConfirmation(order, CheckoutOrder, transport);
      res.json({ order: customerOrder(order) });
    }),
  );
  app.use((req, res) => res.status(404).json({ message: "Not found" }));
  app.use((err, req, res, next) => {
    if (err.code === 11000)
      return res.status(409).json({ message: "Record already exists." });
    if (err instanceof multer.MulterError)
      return res.status(400).json({ message: "Upload one image up to 5 MB." });
    const status =
      err.httpStatus ||
      ([400, 404, 413].includes(err.status) ? err.status : 500);
    if (status === 500)
      console.error("Request failed", req.method, req.route?.path, err.name);
    res.status(status).json({
      message: err.httpStatus
        ? err.message
        : "Request failed. Please try again.",
    });
  });
  return app;
}
async function connectStore(options = {}) {
  if (!MONGO_URI || !JWT_SECRET || JWT_SECRET.length < 32)
    throw Error("Missing database URI or signing key");
  await mongoose.connect(MONGO_URI, options);
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid")
    throw Error("MongoDB transactions required");
  await Promise.all([User.init(), Order.init()]);
}
async function start() {
  await connectStore();
  createApp().listen(process.env.PORT || 5000, () =>
    console.log("Store ready"),
  );
}
if (require.main === module)
  start().catch((e) => {
    console.error(
      "Startup failed. Check MongoDB replica set, indexes and environment.",
      e.name,
    );
    process.exit(1);
  });
module.exports = createApp;
module.exports.connectStore = connectStore;
