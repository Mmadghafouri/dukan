import type { RequestHandler } from "express";
import { model, Schema } from "mongoose";
import { HttpError } from "./errors.js";

// One counter per limit, key and time window. Kept in MongoDB, not memory, because on Vercel
// each request may land on a different instance.
const rateHitSchema = new Schema({
  _id: String,
  count: { type: Number, default: 0 },
  // MongoDB deletes the counter once its window has passed (TTL index).
  expiresAt: { type: Date, required: true, expires: 0 },
});
export const RateHit = model("RateHit", rateHitSchema);

type Limit = { by: "ip" | "email"; max: number; windowMs: number };

const MIN = 60 * 1000;

/**
 * Counts each request per IP and per email (the body's, else the signed-in user's) in fixed
 * windows, and answers 429 once a count passes its max. Use after validate, so the email is clean.
 */
export function rateLimit(name: string, limits: Limit[]): RequestHandler {
  return async (req, _res, next) => {
    const now = Date.now();
    for (const { by, max, windowMs } of limits) {
      const who = by === "ip" ? req.ip : (req.body?.email ?? req.user?.email);
      if (!who) continue;
      const start = now - (now % windowMs);
      const hit = await RateHit.findOneAndUpdate(
        { _id: `${name}:${by}:${who}:${start}` },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(start + windowMs) } },
        { upsert: true, returnDocument: "after" },
      );
      if (hit.count > max) {
        const wait = Math.ceil((start + windowMs - now) / 1000);
        throw new HttpError(
          429,
          "rate_limited",
          "Too many tries. Wait a few minutes and try again",
          undefined,
          wait,
        );
      }
    }
    next();
  };
}

/** Password and code sign-in. */
export const signinLimit = rateLimit("signin", [
  { by: "ip", max: 30, windowMs: 15 * MIN },
  { by: "email", max: 10, windowMs: 15 * MIN },
]);

/** Creating accounts: enough for a household or office, not for a script. */
export const signupLimit = rateLimit("signup", [{ by: "ip", max: 10, windowMs: 60 * MIN }]);

/** Photo uploads, which fill the Blob store. */
export const uploadLimit = rateLimit("upload", [{ by: "ip", max: 30, windowMs: 60 * MIN }]);

/** Every route that emails a code. */
export const sendCodeLimit = rateLimit("send", [
  { by: "ip", max: 10, windowMs: 60 * MIN },
  { by: "email", max: 5, windowMs: 60 * MIN },
]);

/** Remembering searches, which feeds the popular ones. */
export const searchLimit = rateLimit("search", [{ by: "ip", max: 60, windowMs: 15 * MIN }]);

/** Setting a new password with a reset code. */
export const resetLimit = rateLimit("reset", [
  { by: "ip", max: 20, windowMs: 15 * MIN },
  { by: "email", max: 10, windowMs: 15 * MIN },
]);
