const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
test("Netlify handles rewritten URLs, signup, login and binary images", async (t) => {
  const db = await MongoMemoryReplSet.create({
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
  t.after(async () => {
    await mongoose.disconnect();
    await db.stop();
  });
  process.env.MONGO_URI = db.getUri("preview");
  process.env.JWT_SECRET = require("node:crypto").randomUUID();
  process.env.RAZORPAY_KEY_ID = "";
  const { handler } = require("../functions/store");
  const call = (path, data) =>
    handler(
      {
        path,
        httpMethod: data ? "POST" : "GET",
        body: data ? JSON.stringify(data) : null,
        headers: {
          "content-type": "application/json",
          "x-nf-client-connection-ip": "192.0.2.1",
        },
      },
      {},
    );
  const health = await call("/.netlify/functions/store/api/health");
  assert.deepEqual(JSON.parse(health.body), {
    connected: true,
    checkout: false,
  });
  assert.equal((await call("/api/products")).body, "[]");
  const user = {
    email: "shop@example.org",
    password: "samplePassword",
    name: "Sample",
  };
  assert.equal((await call("/api/signup", user)).statusCode, 201);
  const login = await call("/api/login", user);
  assert.ok(JSON.parse(login.body).token);
  const data = Buffer.from([1, 3, 5, 7, 255]);
  await mongoose.model("Image").create({ _id: "example.webp", data });
  const image = await call("/uploads/example.webp");
  assert.equal(image.isBase64Encoded, true);
  assert.deepEqual(Buffer.from(image.body, "base64"), data);
});

test("Netlify admin recovery requires a fresh single-use approval and revokes sessions", async (t) => {
  const crypto = require("node:crypto");
  const db = await MongoMemoryReplSet.create({
    binary: { version: "7.0.24" },
    replSet: { args: ["--nounixsocket", "--wiredTigerCacheSizeGB", "0.3"] },
  });
  t.after(async () => {
    delete process.env.ADMIN_RESET_APPROVAL;
    await mongoose.disconnect();
    await db.stop();
  });
  await mongoose.connect(db.getUri("reset"));
  const User = require("../models/user");
  const app = require("../server")().listen(0);
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + app.address().port + "/api";
  const post = (path, data) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  const account = {
    email: "owner@example.org",
    password: "oldPassword",
    name: "Owner",
  };
  await post("/signup", account);
  const ticket = {
    email: account.email,
    nonce: crypto.randomBytes(32).toString("hex"),
    issued: Date.now(),
    password: "a new test password",
  };
  const approve = ({ email, issued, nonce }) =>
    (process.env.ADMIN_RESET_APPROVAL = crypto
      .createHash("sha256")
      .update(JSON.stringify(["admin-reset-v1", email, issued, nonce]))
      .digest("hex"));
  const reset = async (data) => (await post("/admin-reset", data)).status;
  approve(ticket);
  assert.equal(await reset(ticket), 403);
  await User.updateOne({ email: account.email }, { role: "admin" });
  const session = async (token) =>
    (
      await fetch(base + "/orders", {
        headers: { Authorization: "Bearer " + token },
      })
    ).status;
  const old = (await (await post("/login", account)).json()).token;
  assert.equal(await session(old), 200);
  const expired = { ...ticket, issued: Date.now() - 1800001 };
  approve(expired);
  assert.equal(await reset(expired), 403);
  delete process.env.ADMIN_RESET_APPROVAL;
  assert.equal(await reset(ticket), 403);
  approve(ticket);
  assert.equal(await reset({ ...ticket, email: "other@example.org" }), 403);
  assert.equal(await reset({ ...ticket, password: "short" }), 400);
  assert.deepEqual(
    (await Promise.all([reset(ticket), reset(ticket)])).sort(),
    [200, 403],
  );
  assert.equal(await session(old), 401);
  assert.equal((await post("/login", account)).status, 401);
  const login = await post("/login", { ...account, password: ticket.password });
  assert.equal(await session((await login.json()).token), 200);
});
