const mongoose = require("mongoose");
const Order = require("./order");
const schema = Order.schema.clone();
schema.add({ webhookVerifiedAt: Date });
module.exports = mongoose.model("TestOrder", schema, "test_orders");
