import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { env } from "../../lib/env.js";
import { errorResponse } from "../../lib/openapi.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { User } from "../users/user.model.js";
import { publicUser, toPublicUser } from "../users/user.schema.js";
import { startSession } from "./session.js";
import { notifyLater } from "../notifications/notify.js";

const MAX_AGE_S = 24 * 60 * 60;

// Loose: Telegram signs every field it sends, so unknown ones must be kept for the check.
export const telegramBody = z.looseObject({
  id: z.number().int().positive(),
  first_name: z.string().max(256),
  last_name: z.string().max(256).optional(),
  username: z.string().max(64).optional(),
  photo_url: z.url().max(2048).optional(),
  auth_date: z.number().int(),
  hash: z.string().regex(/^[0-9a-f]{64}$/, "Not a Telegram sign-in"),
});
export type TelegramBody = z.infer<typeof telegramBody>;

/** True when Telegram signed exactly these fields with our bot's token. */
export function isFromTelegram(data: Record<string, unknown>, botToken: string) {
  const { hash, ...fields } = data;
  const checkString = Object.keys(fields)
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join("\n");
  const secret = createHash("sha256").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(checkString).digest();
  const given = Buffer.from(String(hash), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export const telegramRouter = Router();

/** Throws unless Telegram signed this data with our bot in the last day. */
export function checkTelegram(data: TelegramBody) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw new HttpError(503, "telegram_off", "Telegram sign-in is not set up");
  }
  const fresh = Date.now() / 1000 - data.auth_date < MAX_AGE_S;
  if (!fresh || !isFromTelegram(data, env.TELEGRAM_BOT_TOKEN)) {
    throw new HttpError(401, "telegram_failed", "Telegram could not confirm this sign-in");
  }
}

telegramRouter.post("/", validate({ body: telegramBody }), async (req, res) => {
  const data = req.body as TelegramBody;
  checkTelegram(data);

  // Sign-in only: Telegram is connected on the profile first, never used to make an account
  const user = await User.findOne({ telegramId: String(data.id) });
  if (!user) {
    throw new HttpError(404, "telegram_not_linked", "No account has this Telegram connected");
  }
  if (user.blocked) throw new HttpError(403, "blocked", "This account is blocked");
  await startSession(req, res, user._id);
  notifyLater(user._id, "new_sign_in", { device: req.get("user-agent") ?? "" });
  res.json({ user: toPublicUser(user) });
});

export const telegramPaths: ZodOpenApiPathsObject = {
  "/api/auth/telegram": {
    post: {
      summary:
        "Sign in with the data the Telegram Login Widget returns, to the account that connected it",
      requestBody: { content: { "application/json": { schema: telegramBody } } },
      responses: {
        "200": {
          description: "Signed in. Sets the access and refresh cookies.",
          content: { "application/json": { schema: z.object({ user: publicUser }) } },
        },
        "400": errorResponse("A field is not valid"),
        "401": errorResponse("The hash is wrong or the data is over a day old"),
        "403": errorResponse("The account is blocked"),
        "404": errorResponse("No account has this Telegram connected"),
        "503": errorResponse("Telegram sign-in is not set up"),
      },
    },
  },
};
