import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { model, Schema } from "mongoose";
import { env } from "../../lib/env.js";
import { HttpError } from "../../middleware/errors.js";

export const CODE_PURPOSES = ["verify", "signin", "reset"] as const;
export type CodePurpose = (typeof CODE_PURPOSES)[number];

const LIFETIME_MS = 10 * 60 * 1000;
const RESEND_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

// One live code per email and purpose; a new one replaces the old.
const emailCodeSchema = new Schema({
  email: { type: String, required: true },
  purpose: { type: String, enum: CODE_PURPOSES, required: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, required: true },
  // MongoDB deletes the document once this date passes (TTL index).
  expiresAt: { type: Date, required: true, expires: 0 },
});
emailCodeSchema.index({ email: 1, purpose: 1 }, { unique: true });

export const EmailCode = model("EmailCode", emailCodeSchema);

// Keyed, so a leaked database doesn't give away codes by trying all million of them.
const hash = (code: string) => createHmac("sha256", env.AUTH_SECRET).update(code).digest("hex");

/** Makes a new 6-digit code, at most one per email and purpose every 60 s. */
export async function issueCode(email: string, purpose: CodePurpose, now = Date.now()) {
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  try {
    // Atomic: matches only when no code exists or the last one is old enough; otherwise the
    // upsert collides with the unique index.
    await EmailCode.findOneAndUpdate(
      { email, purpose, sentAt: { $lte: new Date(now - RESEND_MS) } },
      {
        codeHash: hash(code),
        attempts: 0,
        sentAt: new Date(now),
        expiresAt: new Date(now + LIFETIME_MS),
      },
      { upsert: true },
    );
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    const last = await EmailCode.findOne({ email, purpose });
    const wait = Math.max(1, Math.ceil(((last?.sentAt.getTime() ?? now) + RESEND_MS - now) / 1000));
    throw new HttpError(
      429,
      "resend_wait",
      `Wait ${wait} seconds before sending a new code`,
      undefined,
      wait,
    );
  }
  return code;
}

/** Uses up the code if it is right; each try counts, and a code allows 5. */
export async function checkCode(
  email: string,
  purpose: CodePurpose,
  code: string,
  now = Date.now(),
) {
  // The attempt is counted before comparing, so parallel guesses can't exceed the limit.
  const doc = await EmailCode.findOneAndUpdate(
    { email, purpose, expiresAt: { $gt: new Date(now) }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { returnDocument: "after" },
  );
  if (!doc) {
    const spent = await EmailCode.exists({ email, purpose, expiresAt: { $gt: new Date(now) } });
    throw spent
      ? new HttpError(429, "too_many_attempts", "Too many wrong tries. Send a new code")
      : new HttpError(400, "code_expired", "This code has expired. Send a new one", {
          code: "This code has expired. Send a new one",
        });
  }
  const given = Buffer.from(hash(code));
  if (!timingSafeEqual(given, Buffer.from(doc.codeHash))) {
    const left = MAX_ATTEMPTS - doc.attempts;
    const message =
      left > 0 ? `The code is wrong. ${left} tries left` : "The code is wrong. Send a new one";
    throw new HttpError(400, "wrong_code", message, { code: message });
  }
  await doc.deleteOne();
}
