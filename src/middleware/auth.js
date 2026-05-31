const jwt = require("jsonwebtoken");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../utils/errorResponse");

const protect = asyncHandler(async (req, res, next) => {
  let token;

  if (req.headers.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    throw new AppError("Not authenticated — token missing", 401, "UNAUTHORIZED");
  }

  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user    = await User.findById(decoded.id).select("-refreshToken");

  if (!user) {
    throw new AppError("User no longer exists", 401, "UNAUTHORIZED");
  }

  req.user = user;
  next();
});

module.exports = { protect };
