const jwt = require("jsonwebtoken");
const User = require("../models/user");

module.exports = async function auth(req, res, next) {
  let decoded;
  try {
    const token = req.headers.authorization?.split(" ")[1];
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
  try {
    const user = await User.findById(decoded.id)
      .select("sessionVersion role")
      .lean();
    if (
      !user ||
      (decoded.version ?? 0) !== (user.sessionVersion ?? 0) ||
      decoded.role !== user.role
    )
      return res.status(401).json({ message: "Sign in again." });
    req.user = decoded;
    next();
  } catch (error) {
    next(error);
  }
};
