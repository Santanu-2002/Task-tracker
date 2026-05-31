const request  = require("supertest");
const mongoose = require("mongoose");
const app      = require("../app");

const MONGO_TEST_URI = "mongodb://localhost:27017/tasktracker_test";

beforeAll(async () => {
  await mongoose.connect(MONGO_TEST_URI);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

describe("Auth — Register & Login", () => {
  const validPayload = {
    name: "Santanu",
    email: "santanu@test.com",
    password: "password123",
    orgName: "Test Org",
  };

  it("should register a new user and return tokens", async () => {
    const res = await request(app).post("/api/auth/register").send(validPayload);

    expect(res.statusCode).toBe(201);
    expect(res.body).toHaveProperty("accessToken");
    expect(res.body).toHaveProperty("refreshToken");
    expect(res.body.user.email).toBe(validPayload.email);
    expect(res.body.user.role).toBe("ADMIN"); 
  });

  it("should return 409 if email already registered", async () => {
    await request(app).post("/api/auth/register").send(validPayload);
    const res = await request(app).post("/api/auth/register").send(validPayload);

    expect(res.statusCode).toBe(409);
    expect(res.body.code).toBe("CONFLICT");
  });

  it("should return 400 if required fields are missing", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "test@test.com" }); 

    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  
  it("should login with correct credentials", async () => {
    await request(app).post("/api/auth/register").send(validPayload);

    const res = await request(app).post("/api/auth/login").send({
      email: validPayload.email,
      password: validPayload.password,
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("accessToken");
  });

  it("should return 401 for wrong password", async () => {
    await request(app).post("/api/auth/register").send(validPayload);

    const res = await request(app).post("/api/auth/login").send({
      email: validPayload.email,
      password: "wrongpassword",
    });

    expect(res.statusCode).toBe(401);
    expect(res.body.code).toBe("UNAUTHORIZED");
  });

  it("should return 401 for non-existent user", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "nobody@test.com",
      password: "anything",
    });

    expect(res.statusCode).toBe(401);
  });
});
