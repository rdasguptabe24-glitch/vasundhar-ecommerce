const crypto = require("node:crypto");
const User = require("./models/user");
const TestOrder = require("./models/test-order");
const { confirmation } = require("./launch-preview");

const mailbox = (s) =>
  typeof s === "string" &&
  s.length <= 254 &&
  /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s);

// The payment environment comes from the server, never from checkout input.
function mailMode(test, env = process.env) {
  if (env.ORDER_MAIL_PROVIDER === "gmail") {
    if (
      !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(
        env.RECEIPT_SCRIPT_URL || "",
      ) ||
      (env.RECEIPT_SECRET || "").length < 32
    )
      return "off";
    if (test && env.ORDER_EMAIL_MODE === "test") return "test";
    if (
      !test &&
      env.ORDER_EMAIL_MODE === "live" &&
      env.RAZORPAY_LIVE_ENABLED === "true" &&
      env.RAZORPAY_KEY_ID?.startsWith("rzp_live_")
    )
      return "live";
    return "off";
  }
  if (env.ORDER_MAIL_PROVIDER && env.ORDER_MAIL_PROVIDER !== "resend")
    return "off";
  if (!env.RESEND_API_KEY) return "off";
  if (test && env.ORDER_EMAIL_MODE === "test" && mailbox(env.ORDER_TEST_INBOX))
    return "test";
  if (
    !test &&
    env.ORDER_EMAIL_MODE === "live" &&
    env.RAZORPAY_LIVE_ENABLED === "true" &&
    env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") &&
    mailbox(env.ORDER_EMAIL_FROM) &&
    !/@resend\.dev$/i.test(env.ORDER_EMAIL_FROM)
  )
    return "live";
  return "off";
}

// Only a new successful settlement may enqueue mail. Old payments stay silent.
function queueConfirmation(order, test) {
  const mode = mailMode(test);
  if (order.status === "Paid" && mode !== "off") order.receiptStatus = "queued";
}

async function sendConfirmation(order, Model, transport = fetch) {
  const test = Model === TestOrder;
  const mode = mailMode(test);
  if (mode === "off" || !order.receiptStatus) return;
  let claimed;
  try {
    const now = Date.now();
    // Replays after the provider's deduplication window must never send again.
    claimed = await Model.findOneAndUpdate(
      {
        _id: order._id,
        status: { $in: ["Paid", "Processing", "Shipped", "Delivered"] },
        paidAt: { $gt: new Date(now - 23 * 3600000) },
        $or: [
          { receiptStatus: { $in: ["queued", "failed"] } },
          {
            receiptStatus: "sending",
            receiptAttemptedAt: { $lt: new Date(now - 60000) },
          },
        ],
      },
      { $set: { receiptStatus: "sending", receiptAttemptedAt: new Date(now) } },
      { returnDocument: "after" },
    ).lean();
    if (!claimed) return;
    const draft = confirmation(claimed);
    if (!draft) throw Error("Ineligible order");
    const gmail = process.env.ORDER_MAIL_PROVIDER === "gmail";
    const to = test
      ? gmail
        ? "vasundharaboutiqueofficial@gmail.com"
        : process.env.ORDER_TEST_INBOX
      : (await User.findById(claimed.user).select("email").lean())?.email;
    if (!mailbox(to)) throw Error("Invalid recipient");
    const text =
      (test
        ? "Simulated order. No money was collected and nothing will ship.\n\n"
        : "") + draft.body;
    if (gmail) {
      const data = JSON.stringify({
        mode,
        id: String(claimed._id),
        time: Date.now(),
        to,
        text,
      });
      const signature = crypto
        .createHmac("sha256", process.env.RECEIPT_SECRET)
        .update(data)
        .digest("base64");
      const response = await transport(process.env.RECEIPT_SCRIPT_URL, {
        method: "POST",
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data, signature }),
      });
      if (!response.ok || (await response.json()).ok !== true)
        throw Error("Mail not accepted");
    } else {
      const response = await transport("https://api.resend.com/emails", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(2500),
        headers: {
          Authorization: "Bearer " + process.env.RESEND_API_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": "vasundhara/" + mode + "/" + claimed._id,
        },
        body: JSON.stringify({
          from:
            "Vasundhara <" +
            (test ? "onboarding@resend.dev" : process.env.ORDER_EMAIL_FROM) +
            ">",
          to: [to],
          subject: (test ? "[TEST] " : "") + draft.subject,
          text,
        }),
      });
      if (!response.ok || !(await response.json()).id)
        throw Error("Mail not accepted");
    }
    await Model.updateOne(
      { _id: claimed._id },
      { $set: { receiptStatus: "accepted" } },
    );
  } catch {
    // Delivery problems must not roll back payment, expose personal data, or fail checkout.
    if (claimed)
      await Model.updateOne(
        {
          _id: claimed._id,
          receiptStatus: "sending",
          receiptAttemptedAt: claimed.receiptAttemptedAt,
        },
        { $set: { receiptStatus: "failed" } },
      ).catch(() => {});
    console.warn("Order email could not be confirmed");
  }
}
module.exports = { mailMode, queueConfirmation, sendConfirmation };
