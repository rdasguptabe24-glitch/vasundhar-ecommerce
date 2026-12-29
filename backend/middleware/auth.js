const jwt = require("jsonwebtoken");
const User = require("../models/user");

module.exports = async function auth(req, res, next) {
  let decoded;
  try {
    const match = /^Bearer +([^\s]+)$/i.exec(req.headers.authorization ?? "");
    if (!match) return res.status(401).json({ message: "Invalid token" });
    decoded = jwt.verify(match[1], process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      maxAge: "1d",
    });
    if (
      typeof decoded.id !== "string" ||
      !/^[a-f0-9]{24}$/.test(decoded.id) ||
      !Number.isInteger(decoded.exp)
    )
      return res.status(401).json({ message: "Invalid token" });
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
