const test = require("node:test");
const assert = require("node:assert/strict");
const { confirmation } = require("../launch-preview");
const paid = {
  _id: "sample",
  status: "Paid",
  paidAt: new Date(),
  paymentId: "fixture",
  items: [{ name: "Kurti", price: 1500, quantity: 2 }],
  discount: 300,
  shipping: 0,
  total: 2700,
};
test("only eligible paid orders with reconciled amounts get a draft", () => {
  for (const change of [
    { status: "Pending" },
    { status: "Review" },
    { status: "Cancelled" },
    { paymentId: null },
    { paidAt: null },
    { total: 1 },
  ])
    assert.equal(confirmation({ ...paid, ...change }), null);
  assert.equal(confirmation(null), null);
  const { body } = confirmation(paid);
  assert.match(body, /₹3,000/);
  assert.match(body, /−₹300/);
  assert.match(body, /Shipping   Free/);
  assert.match(body, /Total paid   ₹2,700/);
});
