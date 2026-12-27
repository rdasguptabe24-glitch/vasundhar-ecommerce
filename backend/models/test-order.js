const mongoose = require("mongoose");
const Order = require("./order");
module.exports = mongoose.model("TestOrder", Order.schema, "test_orders");
