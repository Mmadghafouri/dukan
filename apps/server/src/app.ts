import express from "express";
import { errorHandler, notFound } from "./middleware/errors.js";

// Built separately from index.ts so tests (Supertest) can import the app without opening a port.
export function createApp() {
  const app = express();
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api", notFound);
  app.use(errorHandler);

  return app;
}
