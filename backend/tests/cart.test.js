const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const cart = fs.readFileSync(require.resolve("../../js/cart.js"), "utf8");

for (const failed of [false, true])
  test(
    failed
      ? "Failed payment keeps bag and allows retry after dismissal"
      : "Closing checkout keeps bag and allows retry",
    async () => {
      const calls = [];
      const btn = { dataset: { mode: "test" } },
        message = {};
      const elements = {
        "#checkoutBtn": btn,
        "#paymentMessage": message,
        "#delivery": { reportValidity: () => true },
      };
      let modal, fail;
      class Razorpay {
        constructor(opts) {
          modal = opts;
        }
        on(event, fn) {
          assert.equal(event, "payment.failed");
          fail = fn;
        }
        open() {}
      }
      const context = vm.createContext({
        document: {
          addEventListener() {},
          getElementById() {
            return { addEventListener() {} };
          },
          querySelector: (id) => elements[id],
        },
        window: { Razorpay },
        Razorpay,
        localStorage: {
          getItem: () => "fixture",
          removeItem: () => calls.push("removed"),
        },
        readBag: () => [{ id: "product", price: 1500, quantity: 1 }],
        FormData: class extends Map {
          constructor() {
            super();
          }
        },
        fetch: async (path) => {
          calls.push(path);
          return {
            ok: true,
            json: async () => ({
              key: "rzp_test_fixture",
              order: { id: "order_fixture", amount: 165000, currency: "INR" },
            }),
          };
        },
      });
      vm.runInContext(cart, context);
      await context.handleCheckout();
      if (failed) fail();
      assert.equal(btn.disabled, true);
      modal.modal.ondismiss();
      assert.match(message.textContent, failed ? /failed/ : /closed/);
      assert.equal(btn.disabled, false);
      assert.deepEqual(calls, ["/api/create-order"]);
      await context.handleCheckout();
      assert.equal(calls.length, 2);
      const result = modal.handler({});
      modal.modal.ondismiss();
      await result;
      assert.match(message.textContent, /Test payment verified/);
      assert.deepEqual(calls, [
        "/api/create-order",
        "/api/create-order",
        "/api/verify-payment",
      ]);
    },
  );
