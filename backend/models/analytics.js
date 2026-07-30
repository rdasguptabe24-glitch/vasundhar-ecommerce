const mongoose = require("mongoose");

const analyticsSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },

    sessionId: String,

    event: String,

    page: String,

    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        default: null
    },

    details: Object,

    ip: String,

    browser: String,

    device: String,

    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model("Analytics", analyticsSchema);
