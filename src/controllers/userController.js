const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../utils/errorResponse");

const getUsers = asyncHandler(async (req, res) => {
  const users = await User.find({ organizationId: req.user.organizationId })
    .select("-refreshToken")
    .lean();

  res.status(200).json({ status: 200, count: users.length, data: users });
});


const deleteUser = asyncHandler(async (req, res) => {
  if (req.params.id === req.user._id.toString()) {
    throw new AppError("You cannot delete yourself", 400, "VALIDATION_ERROR");
  }

  const user = await User.findOne({
    _id: req.params.id,
    organizationId: req.user.organizationId,
  });

  if (!user) throw new AppError("User not found in your organization", 404, "NOT_FOUND");

  await user.deleteOne();
  res.status(200).json({ status: 200, message: "User deleted successfully" });
});


const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  const validRoles = ["ADMIN", "MANAGER", "MEMBER"];

  if (!validRoles.includes(role)) {
    throw new AppError(`Role must be one of: ${validRoles.join(", ")}`, 400, "VALIDATION_ERROR");
  }

  const user = await User.findOneAndUpdate(
    { _id: req.params.id, organizationId: req.user.organizationId },
    { role },
    { new: true }
  ).select("-refreshToken");

  if (!user) throw new AppError("User not found in your organization", 404, "NOT_FOUND");

  res.status(200).json({ status: 200, data: user });
});

module.exports = { getUsers, deleteUser, updateUserRole };
