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
