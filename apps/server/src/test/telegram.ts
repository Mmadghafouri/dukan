import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, beforeEach, vi } from "vitest";
import { env } from "../lib/env.js";
import { TELEGRAM_JWKS_URL } from "../modules/auth/telegram.routes.js";

// Stands in for Telegram's signing key; tests serve its public half as Telegram's key list.
const telegram = generateKeyPairSync("ec", { namedCurve: "P-256" });
const stranger = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = { ...telegram.publicKey.export({ format: "jwk" }), kid: "test", alg: "ES256" };

/** Answers fetches of Telegram's key list with the test key; other fetches go through. */
export function useTelegramKeys() {
  beforeEach(() => {
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation((url, init) =>
      String(url) === TELEGRAM_JWKS_URL
        ? Promise.resolve(Response.json({ keys: [jwk] }))
        : realFetch(url, init),
    );
  });
  afterEach(() => vi.restoreAllMocks());
}

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** The body Telegram Login hands the page: an id_token for this Telegram user id. */
export function signedTelegram(
  id: number,
  claims: Record<string, unknown> = {},
  key = telegram.privateKey,
) {
  const now = Math.floor(Date.now() / 1000);
  const head = part({ alg: "ES256", kid: "test", typ: "JWT" });
  const body = part({
    iss: "https://oauth.telegram.org",
    aud: env.TELEGRAM_BOT_TOKEN!.split(":")[0],
    sub: `sub-${id}`,
    iat: now,
    exp: now + 30,
    id: String(id), // as Telegram sends it
    name: "Sara Karimi",
    ...claims,
  });
  const signature = sign("sha256", Buffer.from(`${head}.${body}`), {
    key,
    dsaEncoding: "ieee-p1363",
  });
  return { id_token: `${head}.${body}.${signature.toString("base64url")}` };
}

/** Signed by a key Telegram does not have. */
export const forgedTelegram = (id: number) => signedTelegram(id, {}, stranger.privateKey);
