const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const crypto = require("node:crypto");
const TestOrder = require("../models/test-order");
const User = require("../models/user");
const { mailMode, sendConfirmation } = require("../receipt-mail");
test("Gmail receipt bridge checks mode, signature, recipient and replays without external requests", async (t) => {
  const env = process.env;
  const prev = { ...env };
  t.after(() => {
    for (const key of Object.keys(env)) if (!(key in prev)) delete env[key];
    Object.assign(env, prev);
  });
  const key = crypto.randomBytes(32).toString("hex");
  Object.assign(env, {
    ORDER_MAIL_PROVIDER: "gmail",
    ORDER_EMAIL_MODE: "test",
    RECEIPT_SECRET: key,
    RECEIPT_SCRIPT_URL: "",
  });
  assert.equal(mailMode(true), "off");
  env.RECEIPT_SCRIPT_URL = "https://script.google.com/macros/s/fixture/exec";
  assert.equal(mailMode(true), "test");
  assert.equal(mailMode(false), "off");
  const props = { RECEIPT_SECRET: key, MODE: "test" },
    sent = [];
  const box = {
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => props[k],
        setProperty: (k, v) => (props[k] = v),
        getProperties: () => props,
      }),
    },
    Utilities: {
      Charset: { UTF_8: "utf8" },
      base64Encode: (x) => x.toString("base64"),
      computeHmacSha256Signature: (s, k) =>
        crypto.createHmac("sha256", k).update(s).digest(),
    },
    MailApp: {
      getRemainingDailyQuota: () => 10,
      sendEmail: (m) => sent.push(m),
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }),
    },
  };
  vm.runInNewContext(
    fs.readFileSync(require.resolve("../scripts/Receipt.gs"), "utf8"),
    box,
  );
  const order = {
    _id: "123456789012345678901234",
    receiptStatus: "queued",
    paymentId: "fixture",
    paidAt: new Date(),
    status: "Paid",
    items: [{ name: "Kurti", quantity: 1, price: 1500 }],
    total: 1650,
    discount: 0,
    shipping: 150,
  };
  const fake = {
    findOneAndUpdate: () => ({ lean: async () => order }),
    updateOne: async (_, q) => {
      assert.equal(q.$set.receiptStatus, "accepted");
    },
  };
  t.mock.method(TestOrder, "findOneAndUpdate", fake.findOneAndUpdate);
  t.mock.method(TestOrder, "updateOne", fake.updateOne);
  let req;
  const transport = async (url, opt) => {
    assert.equal(url, env.RECEIPT_SCRIPT_URL);
    req = JSON.parse(opt.body);
    const ok = box.acceptReceipt_(req);
    return { ok: true, json: async () => ({ ok }) };
  };
  await sendConfirmation(order, TestOrder, transport);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "vasundharaboutiqueofficial@gmail.com");
  assert.match(sent[0].body, /Simulated order/);
  assert.equal(box.acceptReceipt_(req), true);
  assert.equal(sent.length, 1);
  assert.equal(box.acceptReceipt_({ ...req, data: req.data + " " }), false);
  const sign = (change) => {
    const data = JSON.stringify({ ...JSON.parse(req.data), ...change });
    return {
      data,
      signature: crypto.createHmac("sha256", key).update(data).digest("base64"),
    };
  };
  assert.equal(box.acceptReceipt_(sign({ to: "other@example.org" })), false);
  assert.equal(box.acceptReceipt_(sign({ time: 0 })), false);
  Object.assign(env, {
    ORDER_EMAIL_MODE: "live",
    RAZORPAY_KEY_ID: "rzp_live_fixture",
    RAZORPAY_LIVE_ENABLED: "true",
  });
  assert.equal(mailMode(true), "off");
  assert.equal(mailMode(false), "live");
  assert.equal(box.acceptReceipt_(sign({ mode: "live" })), false);
  props.MODE = "live";
  t.mock.method(User, "findById", () => ({
    select: () => ({ lean: async () => ({ email: "buyer@example.org" }) }),
  }));
  await sendConfirmation(order, fake, transport);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].to, "buyer@example.org");
  assert.doesNotMatch(sent[1].subject, /TEST/);
});
