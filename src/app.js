require("dotenv").config();
const express    = require("express");
const helmet     = require("helmet");
const cors       = require("cors");
const morgan     = require("morgan");
const rateLimit  = require("express-rate-limit");

const connectDB  = require("./config/db");
const { connectRedis } = require("./config/redis");
const { AppError, errorResponse } = require("./utils/errorResponse");

const authRoutes    = require("./routes/authRoutes");
const userRoutes    = require("./routes/userRoutes");
const projectRoutes = require("./routes/projectRoutes");
const taskRoutes    = require("./routes/taskRoutes");

const app = express();

app.use(helmet());
app.use(cors());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 100,
  standardHeaders: true,
  message: { status: 429, code: "RATE_LIMIT", message: "Too many requests" },
});
app.use("/api", limiter);

app.use(express.json({ limit: "10kb" }));

app.use("/api/auth",     authRoutes);
app.use("/api/users",    userRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks",    taskRoutes);

app.get("/health", (req, res) =>
  res.status(200).json({ status: 200, message: "API is healthy" })
);

app.use((req, res) => {
  errorResponse(res, 404, "NOT_FOUND", `Route ${req.originalUrl} not found`);
});

app.use((err, req, res, next) => {
  // JWT errors
  if (err.name === "JsonWebTokenError") {
    return errorResponse(res, 401, "UNAUTHORIZED", "Invalid token");
  }
  if (err.name === "TokenExpiredError") {
    return errorResponse(res, 401, "TOKEN_EXPIRED", "Token has expired");
  }

  if (err.name === "ValidationError") {
    const message = Object.values(err.errors).map((e) => e.message).join(", ");
    return errorResponse(res, 400, "VALIDATION_ERROR", message);
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return errorResponse(res, 409, "CONFLICT", `${field} already exists`);
  }

  if (err.name === "CastError") {
    return errorResponse(res, 400, "VALIDATION_ERROR", `Invalid ${err.path}: ${err.value}`);
  }

  if (err.isOperational) {
    return errorResponse(res, err.statusCode, err.code, err.message);
  }

  console.error("UNHANDLED ERROR:", err);
  errorResponse(res, 500, "INTERNAL_ERROR", "Something went wrong");
});

const PORT = process.env.PORT || 5000;

const start = async () => {
  await connectDB();
  connectRedis();
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
};

if (process.env.NODE_ENV !== "test") start();

module.exports = app;
