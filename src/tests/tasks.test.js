const request  = require("supertest");
const mongoose = require("mongoose");
const app      = require("../app");

const MONGO_TEST_URI = "mongodb://localhost:27017/tasktracker_test";

let adminToken, managerToken, memberToken;
let projectId, taskId, memberId;

beforeAll(async () => {
  await mongoose.connect(MONGO_TEST_URI);

  const adminRes = await request(app).post("/api/auth/register").send({
    name: "Admin User", email: "admin@test.com",
    password: "password123", orgName: "Test Org",
  });
  adminToken = adminRes.body.accessToken;
  const orgId = adminRes.body.user.id;

  const User = require("../models/User");
  const admin = await User.findById(orgId);

  const managerRes = await request(app).post("/api/auth/register").send({
    name: "Manager User", email: "manager@test.com",
    password: "password123", organizationId: admin.organizationId, role: "MANAGER",
  });
  managerToken = managerRes.body.accessToken;

  const memberRes = await request(app).post("/api/auth/register").send({
    name: "Member User", email: "member@test.com",
    password: "password123", organizationId: admin.organizationId,
  });
  memberToken = memberRes.body.accessToken;
  memberId = memberRes.body.user.id;

  const projRes = await request(app)
    .post("/api/projects")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ name: "Test Project" });
  projectId = projRes.body.data._id;

  const taskRes = await request(app)
    .post("/api/tasks")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      title: "Test Task",
      assigneeId: memberId,
      projectId,
      priority: "HIGH",
    });
  taskId = taskRes.body.data._id;
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

describe("Task Status Transitions", () => {
  it("should allow valid transition TODO → IN_PROGRESS by assignee", async () => {
    const res = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ status: "IN_PROGRESS" });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.status).toBe("IN_PROGRESS");
  });

  it("should reject invalid transition IN_PROGRESS → DONE (must go via IN_REVIEW)", async () => {
    const res = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ status: "DONE" });

    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe("INVALID_TRANSITION");
  });

  it("should allow MANAGER to advance status", async () => {
    const res = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ status: "IN_REVIEW" });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.status).toBe("IN_REVIEW");
  });

  it("should reject status change by non-assignee MEMBER", async () => {
    
    const User = require("../models/User");
    const admin = await User.findOne({ email: "admin@test.com" });

    const otherRes = await request(app).post("/api/auth/register").send({
      name: "Other Member", email: "other@test.com",
      password: "password123", organizationId: admin.organizationId,
    });

    const res = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Authorization", `Bearer ${otherRes.body.accessToken}`)
      .send({ status: "DONE" });

    expect(res.statusCode).toBe(403);
    expect(res.body.code).toBe("FORBIDDEN");
  });

  it("should allow transition to BLOCKED from any active state", async () => {
    const res = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ status: "BLOCKED" });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.status).toBe("BLOCKED");
  });
});

describe("Task RBAC", () => {
  it("MEMBER cannot create a task", async () => {
    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Sneaky task", assigneeId: memberId, projectId });

    expect(res.statusCode).toBe(403);
  });

  it("MEMBER can only see their own tasks", async () => {
    const res = await request(app)
      .get("/api/tasks")
      .set("Authorization", `Bearer ${memberToken}`);

    expect(res.statusCode).toBe(200);
    res.body.data.forEach((task) => {
      expect(task.assigneeId._id).toBe(memberId);
    });
  });

  it("unauthenticated request is rejected", async () => {
    const res = await request(app).get("/api/tasks");
    expect(res.statusCode).toBe(401);
  });
});
