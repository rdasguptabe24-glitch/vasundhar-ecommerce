// Copy into a private standalone Apps Script project owned by the boutique.
// Run setup once. Never share the generated key or paste it into source code.
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("RECEIPT_SECRET")) {
    props.setProperty(
      "RECEIPT_SECRET",
      Utilities.getUuid() + Utilities.getUuid(),
    );
    props.setProperty("MODE", "test");
  }
  MailApp.getRemainingDailyQuota();
}
function doPost(e) {
  let ok = false;
  try {
    ok = acceptReceipt_(JSON.parse(e.postData.contents));
  } catch (_) {}
  return ContentService.createTextOutput(
    JSON.stringify({ ok: ok }),
  ).setMimeType(ContentService.MimeType.JSON);
}
function acceptReceipt_(request) {
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty("RECEIPT_SECRET");
  const data = request.data;
  if (
    !key ||
    key.length < 32 ||
    typeof data !== "string" ||
    data.length > 20000
  )
    return false;
  const expected = Utilities.base64Encode(
    Utilities.computeHmacSha256Signature(data, key, Utilities.Charset.UTF_8),
  );
  if (
    typeof request.signature !== "string" ||
    expected.length !== request.signature.length
  )
    return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++)
    diff |= expected.charCodeAt(i) ^ request.signature.charCodeAt(i);
  if (diff) return false;
  const m = JSON.parse(data);
  if (
    !Number.isSafeInteger(m.time) ||
    Math.abs(Date.now() - m.time) > 300000 ||
    !["test", "live"].includes(m.mode) ||
    props.getProperty("MODE") !== m.mode ||
    !/^[a-f0-9]{24}$/.test(m.id) ||
    typeof m.text !== "string" ||
    !m.text ||
    !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(m.to)
  )
    return false;
  if (m.mode === "test" && m.to !== "vasundharaboutiqueofficial@gmail.com")
    return false;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return false;
  try {
    const now = Date.now();
    const tag = "receipt_" + m.mode + "_" + m.id;
    const previous = props.getProperty(tag);
    if (previous) return previous.startsWith("sent:");
    const entries = props.getProperties();
    for (const k of Object.keys(entries)) {
      if (
        k.startsWith("receipt_") &&
        Number(entries[k].split(":")[1]) < now - 48 * 3600000
      )
        props.deleteProperty(k);
    }
    if (MailApp.getRemainingDailyQuota() < 1) return false;
    // Ambiguous send errors need manual review to avoid duplicate receipts.
    props.setProperty(tag, "pending:" + now);
    MailApp.sendEmail({
      to: m.to,
      name: "Vasundhara Boutique",
      subject:
        (m.mode === "test" ? "[TEST] " : "") +
        "Vasundhara · Order #" +
        m.id +
        " confirmed",
      body: m.text,
    });
    props.setProperty(tag, "sent:" + now);
    return true;
  } finally {
    lock.releaseLock();
  }
}
