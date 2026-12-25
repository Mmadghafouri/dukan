import SwaggerParser from "@apidevtools/swagger-parser";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { connectDb } from "./lib/db.js";

const app = createApp();
let mongo: MongoMemoryServer;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDb(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe("health", () => {
  it("reports the database as up", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, db: "up" });
  });

  it("answers 503 when the database is down", async () => {
    await mongoose.disconnect();
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, db: "down" });
    await connectDb(mongo.getUri());
  });
});

describe("headers", () => {
  it("sends the security headers and hides the framework", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers).toMatchObject({
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-frame-options": "DENY",
    });
    expect(res.headers).not.toHaveProperty("x-powered-by");
  });
});

describe("openapi", () => {
  it("serves a valid OpenAPI 3.1 spec that describes /api/health", async () => {
    const res = await request(app).get("/api/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.1.0");
    expect(res.body.paths["/api/health"].get.responses).toHaveProperty("200");
    expect(res.body.components.schemas).toHaveProperty("Error");
    await expect(SwaggerParser.validate(res.body)).resolves.toBeTruthy();
  });
});

describe("errors", () => {
  it("returns 404 in the error shape for an unknown /api route", async () => {
    const res = await request(app).get("/api/nope");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: "not_found", message: "No route for GET /api/nope" },
    });
  });

  it("returns 400 for a body that is not valid JSON", async () => {
    const res = await request(app)
      .post("/api/health")
      .set("Content-Type", "application/json")
      .send("{bad");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("bad_json");
  });
});
