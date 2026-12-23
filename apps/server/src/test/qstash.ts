import { createHash, createHmac } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { env } from "../lib/env.js";
import { jobUrl } from "../lib/qstash.js";

const b64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

/** An Upstash-Signature as QStash makes it: a JWT (HS256) over the URL and a hash of the body. */
export function qstashSignature(url: string, body: string, key = env.QSTASH_CURRENT_SIGNING_KEY!) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: "Upstash",
      sub: url,
      iat: now,
      nbf: now,
      exp: now + 300,
      jti: String(Math.random()),
      body: b64url(createHash("sha256").update(body).digest()),
    }),
  );
  const signature = b64url(createHmac("sha256", key).update(`${header}.${claims}`).digest());
  return `${header}.${claims}.${signature}`;
}

/** Calls a job route as QStash does, signed unless `signature` is given. */
export function sendJob(app: Express, path: string, body: object, signature?: string) {
  const raw = JSON.stringify(body);
  return request(app)
    .post(path)
    .set("Content-Type", "application/json")
    .set("Upstash-Signature", signature ?? qstashSignature(jobUrl(path), raw))
    .send(raw);
}
