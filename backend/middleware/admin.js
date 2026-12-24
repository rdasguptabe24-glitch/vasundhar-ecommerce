const User = require("../models/user");

module.exports = async function admin(req, res, next) {
  try {
    if (
      req.user.role !== "admin" ||
      !(await User.exists({ _id: req.user.id, role: "admin" }))
    ) {
      return res.status(403).json({ message: "Admin access only" });
    }
    next();
  } catch (error) {
    next(error);
  }
};
