const mongoose = require("mongoose");
const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  items: [
    {
      product: mongoose.Schema.Types.ObjectId,
      name: String,
      price: Number,
      image: String,
      quantity: Number,
    },
  ],
  delivery: { name: String, phone: String, address: String, pin: String },
  total: { type: Number, required: true },
  shipping: Number,
  discount: Number,
  status: {
    type: String,
    enum: [
      "Pending",
      "Paid",
      "Review",
      "Processing",
      "Shipped",
      "Delivered",
      "Cancelled",
    ],
    default: "Pending",
  },
  gatewayId: { type: String, unique: true, sparse: true },
  paymentId: String,
  paidAt: Date,
  receiptStatus: {
    type: String,
    enum: ["queued", "sending", "accepted", "failed"],
  },
  receiptAttemptedAt: Date,
  createdAt: { type: Date, default: Date.now },
});
module.exports = mongoose.model("Order", orderSchema);
