import { Client, Receiver } from "@upstash/qstash";
import { env } from "./env.js";

// QSTASH_DEV=true makes the SDK start and use the local QStash server (dev only).
const devMode = env.NODE_ENV === "production" ? false : env.QSTASH_DEV ? true : undefined;

/** The QStash client, or null when neither QSTASH_TOKEN nor QSTASH_DEV is set. */
export const qstash =
  env.QSTASH_TOKEN || devMode
    ? new Client({ token: env.QSTASH_TOKEN, baseUrl: env.QSTASH_URL, devMode })
    : null;

/** Checks the Upstash-Signature of QStash's calls. */
export const receiver = new Receiver({
  currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY,
  nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY,
  devMode,
});

/** The public address QStash calls for a job path, e.g. /internal/jobs/advance. */
export const jobUrl = (path: string) => new URL(path, env.SERVER_URL).href;
