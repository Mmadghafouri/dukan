import { createPublicKey, verify, type JsonWebKey } from "node:crypto";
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

const ISSUER = "https://oauth.telegram.org";
export const TELEGRAM_JWKS_URL = `${ISSUER}/.well-known/jwks.json`;

/** What Telegram Login (telegram-login.js) hands the page: an OIDC id_token Telegram signed. */
export const telegramBody = z.object({ id_token: z.string().max(8192) });
export type TelegramBody = z.infer<typeof telegramBody>;

type Jwk = JsonWebKey & { kid?: string; alg?: string };
let keys: Jwk[] = [];
let keysAt = 0;

/** Telegram's public key by id; refetched hourly, or at most once a minute for an unknown id. */
async function telegramKey(kid: unknown) {
  const known = keys.find((key) => key.kid === kid);
  const age = Date.now() - keysAt;
  if ((!known && age > 60_000) || age > 60 * 60_000) {
    const res = await fetch(TELEGRAM_JWKS_URL);
    if (!res.ok) throw new HttpError(502, "telegram_failed", "Telegram's keys could not be loaded");
    keys = ((await res.json()) as { keys: Jwk[] }).keys;
    keysAt = Date.now();
  }
  return keys.find((key) => key.kid === kid);
}

const fromPart = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

/**
 * The Telegram user id in an id_token Telegram signed for our bot and that has not expired;
 * throws otherwise.
 */
export async function checkTelegram(idToken: string) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw new HttpError(503, "telegram_off", "Telegram sign-in is not set up");
  }
  const failed = new HttpError(401, "telegram_failed", "Telegram could not confirm this sign-in");
  const [head = "", body = "", signature = ""] = idToken.split(".");
  try {
    const header = fromPart(head);
    const key = await telegramKey(header.kid);
    // The key's own alg, never the token's choice alone
    if (!key?.alg || key.alg !== header.alg) throw failed;
    const signed = verify(
      key.alg === "EdDSA" ? null : "sha256",
      Buffer.from(`${head}.${body}`),
      { key: createPublicKey({ key, format: "jwk" }), dsaEncoding: "ieee-p1363" },
      Buffer.from(signature, "base64url"),
    );
    const claims = fromPart(body);
    const botId = env.TELEGRAM_BOT_TOKEN.split(":")[0];
    const forUs = [claims.aud].flat().map(String).includes(botId!);
    const fresh = typeof claims.exp === "number" && claims.exp * 1000 > Date.now();
    if (!signed || claims.iss !== ISSUER || !forUs || !fresh) throw failed;
    // Telegram sends the user id as a string ("12345"); the same id the old widget sent as a number
    const id = String(claims.id);
    if (!/^[1-9]\d{0,19}$/.test(id)) throw failed;
    return id;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw failed;
  }
}

export const telegramRouter = Router();

telegramRouter.post("/", validate({ body: telegramBody }), async (req, res) => {
  const telegramId = await checkTelegram((req.body as TelegramBody).id_token);
  // Sign-in only: Telegram is connected on the profile first, never used to make an account
  const user = await User.findOne({ telegramId });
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
      summary: "Sign in with the id_token Telegram Login returns, to the account that connected it",
      requestBody: { content: { "application/json": { schema: telegramBody } } },
      responses: {
        "200": {
          description: "Signed in. Sets the access and refresh cookies.",
          content: { "application/json": { schema: z.object({ user: publicUser }) } },
        },
        "400": errorResponse("A field is not valid"),
        "401": errorResponse("The token is not signed by Telegram for this bot, or has expired"),
        "403": errorResponse("The account is blocked"),
        "404": errorResponse("No account has this Telegram connected"),
        "503": errorResponse("Telegram sign-in is not set up"),
      },
    },
  },
};
