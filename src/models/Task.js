const mongoose = require("mongoose");

const STATUSES   = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE", "BLOCKED"];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH"];

const STATUS_TRANSITIONS = {
  TODO:        ["IN_PROGRESS", "BLOCKED"],
  IN_PROGRESS: ["IN_REVIEW", "BLOCKED"],
  IN_REVIEW:   ["DONE", "BLOCKED"],
  DONE:        [],          
  BLOCKED:     ["TODO"],   
};

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, "Title is required"], trim: true },
    description: { type: String, trim: true },
    priority: { type: String, enum: PRIORITIES, default: "MEDIUM" },
    status:   { type: String, enum: STATUSES,   default: "TODO"   },
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Assignee is required"],
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: [true, "Project is required"],
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },
    due_date: {
      type: Date,
      validate: {
        validator: (v) => !v || v > new Date(),
        message: "due_date must be a future date",
      },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

taskSchema.index({ status: 1, organizationId: 1 });

taskSchema.index({ assigneeId: 1, organizationId: 1 });

taskSchema.index({ due_date: 1 });

module.exports = mongoose.model("Task", taskSchema);
module.exports.STATUS_TRANSITIONS = STATUS_TRANSITIONS;
module.exports.STATUSES = STATUSES;
