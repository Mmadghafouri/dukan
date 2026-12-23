import express, { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { jobUrl, receiver } from "../lib/qstash.js";
import { errorResponse } from "../lib/openapi.js";
import { HttpError } from "../middleware/errors.js";
import { validate } from "../middleware/validate.js";
import { json } from "../modules/auth/auth.routes.js";
import { advance, advanceBody } from "./advance.js";
import { demoReset } from "./demo-reset.js";
import { releaseEarnings } from "./release-earnings.js";

/** Lets a request through only with a valid Upstash-Signature for this URL and raw body. */
const fromQStash: RequestHandler = async (req, _res, next) => {
  const body = typeof req.body === "string" ? req.body : "";
  try {
    await receiver.verify({
      signature: req.get("upstash-signature") ?? "",
      body,
      url: jobUrl(req.originalUrl),
    });
  } catch {
    throw new HttpError(401, "bad_signature", "Not signed by QStash");
  }
  try {
    // A schedule's call has no body.
    req.body = body ? JSON.parse(body) : {};
  } catch {
    throw new HttpError(400, "bad_json", "The request body is not valid JSON");
  }
  next();
};

const advanceResponse = z.object({ result: z.enum(["moved", "repeat", "off", "stale"]) });

/** QStash's callbacks. Mounted before express.json(): the signature covers the raw body. */
export const jobsRouter = Router();
jobsRouter.use(express.text({ type: "*/*" }), fromQStash);

jobsRouter.post("/advance", validate({ body: advanceBody }), async (req, res) => {
  const body: z.infer<typeof advanceResponse> = { result: await advance(req.body) };
  res.json(body);
});

const releaseResponse = z.object({ released: z.number().int() });
jobsRouter.post("/release-earnings", async (_req, res) => {
  const body: z.infer<typeof releaseResponse> = { released: await releaseEarnings() };
  res.json(body);
});

const resetResponse = z.object({
  deletedOrders: z.number().int(),
  deletedVisitors: z.number().int(),
});
jobsRouter.post("/demo-reset", async (_req, res) => {
  const body: z.infer<typeof resetResponse> = await demoReset();
  res.json(body);
});

const signed = { header: z.object({ "upstash-signature": z.string() }) };

export const jobsPaths: ZodOpenApiPathsObject = {
  "/internal/jobs/advance": {
    post: {
      summary: "Move an auto-processed item one step (called by QStash)",
      description:
        "Needs QStash's Upstash-Signature. Does nothing while auto-processing is off (`off`) or once the item has left `from` (`stale`); a repeat (`repeat`) only re-schedules the next step.",
      requestParams: signed,
      requestBody: { content: json(advanceBody) },
      responses: {
        "200": { description: "What happened", content: json(advanceResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed by QStash (bad_signature)"),
      },
    },
  },
  "/internal/jobs/release-earnings": {
    post: {
      summary: "Release seller earnings whose return window closed (hourly QStash schedule)",
      description:
        "Needs QStash's Upstash-Signature. Moves each Delivered package's pending earning, 7 days after delivery and with no open return, to available, and tells the seller.",
      requestParams: signed,
      responses: {
        "200": { description: "How many earnings were released", content: json(releaseResponse) },
        "401": errorResponse("Not signed by QStash (bad_signature)"),
      },
    },
  },
  "/internal/jobs/demo-reset": {
    post: {
      summary: "Reset the demo (QStash schedule, 03:00 UTC)",
      description:
        "Needs QStash's Upstash-Signature. Puts the seeded catalog and demo accounts back to their seed state, deletes their orders and the visitors inactive for 7 days, and rebuilds platform revenue. Safe to run again.",
      requestParams: signed,
      responses: {
        "200": { description: "What was deleted", content: json(resetResponse) },
        "401": errorResponse("Not signed by QStash (bad_signature)"),
      },
    },
  },
};
