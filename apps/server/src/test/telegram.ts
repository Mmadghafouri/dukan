import { createHash, createHmac } from "node:crypto";
import { env } from "../lib/env.js";

/** Signs the fields the way Telegram does (core.telegram.org/widgets/login#checking-authorization). */
export function signedTelegram(
  fields: Record<string, string | number>,
  token = env.TELEGRAM_BOT_TOKEN!,
) {
  const checkString = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("\n");
  const key = createHash("sha256").update(token).digest();
  return { ...fields, hash: createHmac("sha256", key).update(checkString).digest("hex") };
}
