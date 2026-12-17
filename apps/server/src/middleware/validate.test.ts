import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { errorHandler, HttpError } from "./errors.js";
import { validate } from "./validate.js";

// A small app with one test route, so the checks don't depend on any real route.
const app = express();
app.use(express.json());
app.post(
  "/items/:id",
  validate({
    body: z.object({ name: z.string().min(2), price: z.number().int().positive() }),
    query: z.object({ page: z.coerce.number().int().min(1).default(1) }),
    params: z.object({ id: z.string().length(4) }),
  }),
  (req, res) => {
    res.json({ body: req.body, query: req.query, params: req.params });
  },
);
app.get("/boom", () => {
  throw new Error("secret detail");
});
app.get("/teapot", () => {
  throw new HttpError(418, "teapot", "No coffee here");
});
app.use(errorHandler);

describe("validate", () => {
  it("passes parsed values to the route", async () => {
    const res = await request(app).post("/items/ab12?page=3").send({ name: "Lamp", price: 1299 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      body: { name: "Lamp", price: 1299 },
      query: { page: 3 },
      params: { id: "ab12" },
    });
  });

  it("applies defaults from the schema", async () => {
    const res = await request(app).post("/items/ab12").send({ name: "Lamp", price: 1 });
    expect(res.body.query).toEqual({ page: 1 });
  });

  it("returns 400 with one field error per problem", async () => {
    const res = await request(app).post("/items/x?page=0").send({ name: "L" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_input");
    expect(Object.keys(res.body.error.fields).sort()).toEqual([
      "name",
      "params.id",
      "price",
      "query.page",
    ]);
  });

  it("reports a missing body as one field error", async () => {
    const res = await request(app).post("/items/ab12");
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual(["body"]);
  });
});

describe("errorHandler", () => {
  it("sends an HttpError's own status and code", async () => {
    const res = await request(app).get("/teapot");
    expect(res.status).toBe(418);
    expect(res.body).toEqual({ error: { code: "teapot", message: "No coffee here" } });
  });

  it("hides unknown errors behind a 500", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(app).get("/boom");
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "internal", message: "Something went wrong" } });
    expect(JSON.stringify(res.body)).not.toContain("secret detail");
    log.mockRestore();
  });
});
