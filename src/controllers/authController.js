const jwt      = require("jsonwebtoken");
const User     = require("../models/User");
const Organization = require("../models/Organization");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../utils/errorResponse");

// ── Token helpers ─────────────────────────────────────────────────────────────
const signAccess = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  });

const signRefresh = (id) =>
  jwt.sign({ id }, process.env.REFRESH_TOKEN_SECRET, {
    expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN,
  });

const sendTokens = async (user, statusCode, res) => {
  const accessToken  = signAccess(user._id);
  const refreshToken = signRefresh(user._id);

  
  user.refreshToken = refreshToken;
  await user.save({ validateBeforeSave: false });

  res.status(statusCode).json({
    status: statusCode,
    accessToken,
    refreshToken,
    user: { id: user._id, name: user.name, email: user.email, role: user.role },
  });
};


const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, orgName, organizationId } = req.body;

  if (!name || !email || !password) {
    throw new AppError("name, email and password are required", 400, "VALIDATION_ERROR");
  }

  const exists = await User.findOne({ email });
  if (exists) throw new AppError("Email already registered", 409, "CONFLICT");

  let orgId;

  if (orgName) {
    const org = await Organization.create({ name: orgName, createdBy: "000000000000000000000000" });
    orgId = org._id;
    const user = await User.create({ name, email, password, role: "ADMIN", organizationId: orgId });
    org.createdBy = user._id;
    await org.save();
    return sendTokens(user, 201, res);
  }

  if (!organizationId) {
    throw new AppError("Provide orgName (to create) or organizationId (to join)", 400, "VALIDATION_ERROR");
  }

  const org = await Organization.findById(organizationId);
  if (!org) throw new AppError("Organization not found", 404, "NOT_FOUND");

  const user = await User.create({
    name, email, password,
    role: role || "MEMBER",
    organizationId,
  });

  sendTokens(user, 201, res);
});


const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new AppError("Email and password are required", 400, "VALIDATION_ERROR");
  }

  const user = await User.findOne({ email }).select("+password +refreshToken");
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError("Invalid credentials", 401, "UNAUTHORIZED");
  }

  sendTokens(user, 200, res);
});

const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) throw new AppError("Refresh token required", 400, "VALIDATION_ERROR");

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);
  } catch {
    throw new AppError("Invalid or expired refresh token", 401, "UNAUTHORIZED");
  }

  const user = await User.findById(decoded.id).select("+refreshToken");
  if (!user || user.refreshToken !== refreshToken) {
    throw new AppError("Refresh token reuse detected", 401, "UNAUTHORIZED");
  }

  sendTokens(user, 200, res);
});

const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { refreshToken: null });
  res.status(200).json({ status: 200, message: "Logged out successfully" });
});

module.exports = { register, login, refresh, logout };
