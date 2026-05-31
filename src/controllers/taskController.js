const Task = require("../models/Task");
const { STATUS_TRANSITIONS } = require("../models/Task");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../utils/errorResponse");
const { keys, getCache, setCache, invalidateTaskCache } = require("../utils/cache");

const buildFilter = (query, orgId, userId, role) => {
  const filter = { organizationId: orgId };

  // MEMBER can only see their own tasks
  if (role === "MEMBER") filter.assigneeId = userId;

  if (query.status)     filter.status     = query.status;
  if (query.priority)   filter.priority   = query.priority;
  if (query.assigneeId) filter.assigneeId = query.assigneeId;

  return filter;
};

const getTasks = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10, status, priority, assigneeId } = req.query;
  const orgId  = req.user.organizationId.toString();
  const userId = req.user._id.toString();
  const role   = req.user.role;

  const cacheKey = role === "MEMBER"
    ? keys.tasksByAssignee(orgId, userId)
    : keys.tasksByOrg(orgId);

  const hasFilters = status || priority || assigneeId;
  if (!hasFilters) {
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json({ status: 200, fromCache: true, ...cached });
    }
  }

  const filter = buildFilter(req.query, orgId, userId, role);
  const skip   = (parseInt(page) - 1) * parseInt(limit);

  const [tasks, total] = await Promise.all([
    Task.find(filter)
      .populate("assigneeId", "name email role")
      .populate("projectId", "name")
      .populate("createdBy", "name email")
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 })
      .lean(),
    Task.countDocuments(filter),
  ]);

  const payload = {
    count: tasks.length,
    total,
    page: parseInt(page),
    totalPages: Math.ceil(total / parseInt(limit)),
    data: tasks,
  };

  if (!hasFilters) await setCache(cacheKey, payload);

  res.status(200).json({ status: 200, fromCache: false, ...payload });
});


const getTask = asyncHandler(async (req, res) => {
  const task = await Task.findOne({
    _id: req.params.id,
    organizationId: req.user.organizationId,
  })
    .populate("assigneeId", "name email role")
    .populate("projectId", "name")
    .lean();

  if (!task) throw new AppError("Task not found", 404, "NOT_FOUND");

  if (
    req.user.role === "MEMBER" &&
    task.assigneeId._id.toString() !== req.user._id.toString()
  ) {
    throw new AppError("Not authorized to view this task", 403, "FORBIDDEN");
  }

  res.status(200).json({ status: 200, data: task });
});

const createTask = asyncHandler(async (req, res) => {
  const { title, description, priority, assigneeId, projectId, due_date } = req.body;

  if (!title)      throw new AppError("Title is required", 400, "VALIDATION_ERROR");
  if (!assigneeId) throw new AppError("Assignee is required", 400, "VALIDATION_ERROR");
  if (!projectId)  throw new AppError("Project is required", 400, "VALIDATION_ERROR");

  if (due_date && new Date(due_date) <= new Date()) {
    throw new AppError("due_date must be a future date", 400, "VALIDATION_ERROR");
  }


  const assignee = await User.findOne({
    _id: assigneeId,
    organizationId: req.user.organizationId,
  });
  if (!assignee) throw new AppError("Assignee not found in your organization", 404, "NOT_FOUND");

  const task = await Task.create({
    title, description, priority, assigneeId, projectId, due_date,
    organizationId: req.user.organizationId,
    createdBy: req.user._id,
  });

  await invalidateTaskCache(req.user.organizationId.toString(), assigneeId);

  res.status(201).json({ status: 201, data: task });
});


const updateTask = asyncHandler(async (req, res) => {
  const task = await Task.findOne({
    _id: req.params.id,
    organizationId: req.user.organizationId,
  });

  if (!task) throw new AppError("Task not found", 404, "NOT_FOUND");

  if (
    req.user.role === "MEMBER" &&
    task.assigneeId.toString() !== req.user._id.toString()
  ) {
    throw new AppError("Not authorized to update this task", 403, "FORBIDDEN");
  }

  const allowed = ["title", "description", "priority", "due_date"];
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) task[field] = req.body[field];
  });

  if (req.body.assigneeId && req.user.role !== "MEMBER") {
    const assignee = await User.findOne({
      _id: req.body.assigneeId,
      organizationId: req.user.organizationId,
    });
    if (!assignee) throw new AppError("Assignee not found in organization", 404, "NOT_FOUND");
    task.assigneeId = req.body.assigneeId;
  }

  await task.save();
  await invalidateTaskCache(req.user.organizationId.toString(), task.assigneeId.toString());

  res.status(200).json({ status: 200, data: task });
});

const updateTaskStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status) throw new AppError("Status is required", 400, "VALIDATION_ERROR");

  const task = await Task.findOne({
    _id: req.params.id,
    organizationId: req.user.organizationId,
  });

  if (!task) throw new AppError("Task not found", 404, "NOT_FOUND");


  const isAssignee = task.assigneeId.toString() === req.user._id.toString();
  const isManager  = ["MANAGER", "ADMIN"].includes(req.user.role);

  if (!isAssignee && !isManager) {
    throw new AppError("Only the assignee or a MANAGER can change task status", 403, "FORBIDDEN");
  }


  const allowed = STATUS_TRANSITIONS[task.status];
  if (!allowed.includes(status)) {
    throw new AppError(
      `Invalid transition: ${task.status} → ${status}. Allowed: ${allowed.join(", ") || "none"}`,
      400,
      "INVALID_TRANSITION"
    );
  }

  task.status = status;
  if (status === "DONE") task.completedAt = new Date();

  await task.save();
  await invalidateTaskCache(req.user.organizationId.toString(), task.assigneeId.toString());

  res.status(200).json({ status: 200, data: task });
});


const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findOne({
    _id: req.params.id,
    organizationId: req.user.organizationId,
  });

  if (!task) throw new AppError("Task not found", 404, "NOT_FOUND");

  await invalidateTaskCache(req.user.organizationId.toString(), task.assigneeId.toString());
  await task.deleteOne();

  res.status(200).json({ status: 200, message: "Task deleted successfully" });
});


const getAnalytics = asyncHandler(async (req, res) => {
  const orgId = req.user.organizationId;
  const now   = new Date();

  const [overdueStats, completionStats] = await Promise.all([
    Task.aggregate([
      {
        $match: {
          organizationId: orgId,
          status: { $nin: ["DONE"] },
          due_date: { $lt: now },
        },
      },
      {
        $group: {
          _id: "$assigneeId",
          overdueCount: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: "$user" },
      {
        $project: {
          _id: 0,
          userId: "$_id",
          name: "$user.name",
          email: "$user.email",
          overdueCount: 1,
        },
      },
      { $sort: { overdueCount: -1 } },
    ]),

    Task.aggregate([
      {
        $match: {
          organizationId: orgId,
          status: "DONE",
          completedAt: { $exists: true },
        },
      },
      {
        $project: {
          assigneeId: 1,
          completionTimeHours: {
            $divide: [
              { $subtract: ["$completedAt", "$createdAt"] },
              1000 * 60 * 60, // ms → hours
            ],
          },
        },
      },
      {
        $group: {
          _id: "$assigneeId",
          avgCompletionHours: { $avg: "$completionTimeHours" },
          completedTasks: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: "$user" },
      {
        $project: {
          _id: 0,
          userId: "$_id",
          name: "$user.name",
          email: "$user.email",
          avgCompletionHours: { $round: ["$avgCompletionHours", 2] },
          completedTasks: 1,
        },
      },
    ]),
  ]);

  res.status(200).json({
    status: 200,
    data: { overdueByUser: overdueStats, completionStats },
  });
});

module.exports = {
  getTasks,
  getTask,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  getAnalytics,
};
