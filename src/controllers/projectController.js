const Project = require("../models/Project");
const asyncHandler = require("../utils/asyncHandler");
const { AppError } = require("../utils/errorResponse");


const createProject = asyncHandler(async (req, res) => {
  const { name, description } = req.body;
  if (!name) throw new AppError("Project name is required", 400, "VALIDATION_ERROR");

  const project = await Project.create({
    name,
    description,
    organizationId: req.user.organizationId,
    createdBy: req.user._id,
  });

  res.status(201).json({ status: 201, data: project });
});


const getProjects = asyncHandler(async (req, res) => {
  const projects = await Project.find({ organizationId: req.user.organizationId })
    .populate("createdBy", "name email")
    .lean();

  res.status(200).json({ status: 200, count: projects.length, data: projects });
});


const deleteProject = asyncHandler(async (req, res) => {
  const project = await Project.findOne({
    _id: req.params.id,
    organizationId: req.user.organizationId,
  });

  if (!project) throw new AppError("Project not found", 404, "NOT_FOUND");

  await project.deleteOne();
  res.status(200).json({ status: 200, message: "Project deleted" });
});

module.exports = { createProject, getProjects, deleteProject };
