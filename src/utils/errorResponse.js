class AppError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.statusCode = statusCode;
    this.code = code || "ERROR";
    this.isOperational = true;
  }
}

const errorResponse = (res, statusCode, code, message) => {
  return res.status(statusCode).json({ status: statusCode, code, message });
};

module.exports = { AppError, errorResponse };
