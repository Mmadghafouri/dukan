import express, { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { jobUrl, receiver } from "../lib/qstash.js";
import { errorResponse } from "../lib/openapi.js";
import { HttpError } from "../middleware/errors.js";
import { validate } from "../middleware/validate.js";
import { json } from "../modules/auth/auth.routes.js";
import { advance, advanceBody } from "./advance.js";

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
    req.body = JSON.parse(body);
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

export const jobsPaths: ZodOpenApiPathsObject = {
  "/internal/jobs/advance": {
    post: {
      summary: "Move an auto-processed item one step (called by QStash)",
      description:
        "Needs QStash's Upstash-Signature. Does nothing while auto-processing is off (`off`) or once the item has left `from` (`stale`); a repeat (`repeat`) only re-schedules the next step.",
      requestParams: { header: z.object({ "upstash-signature": z.string() }) },
      requestBody: { content: json(advanceBody) },
      responses: {
        "200": { description: "What happened", content: json(advanceResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed by QStash (bad_signature)"),
      },
    },
  },
};
