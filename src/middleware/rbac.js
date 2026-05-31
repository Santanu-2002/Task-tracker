const { AppError } = require("../utils/errorResponse");

const ROLE_LEVELS = { ADMIN: 3, MANAGER: 2, MEMBER: 1 };

const allowRoles = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    throw new AppError(
      `Role '${req.user.role}' is not authorized for this action`,
      403,
      "FORBIDDEN"
    );
  }
  next();
};

const requireMinRole = (minRole) => (req, res, next) => {
  if (ROLE_LEVELS[req.user.role] < ROLE_LEVELS[minRole]) {
    throw new AppError(
      `Requires at least '${minRole}' role`,
      403,
      "FORBIDDEN"
    );
  }
  next();
};

const sameOrgOnly = (req, res, next) => {
  next();
};

module.exports = { allowRoles, requireMinRole, sameOrgOnly };
