import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { CookieOptions, Request, Response } from "express";
import type { Types } from "mongoose";
import { env } from "../../lib/env.js";
import { pushTo } from "../../lib/pusher.js";
import { HttpError } from "../../middleware/errors.js";
import { User } from "../users/user.model.js";
import { Session } from "./session.model.js";

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";
const ACCESS_MS = 15 * 60 * 1000;
const REFRESH_MS = 30 * 24 * 60 * 60 * 1000;

const base: CookieOptions = { httpOnly: true, secure: true, sameSite: "lax" };
const accessOptions: CookieOptions = { ...base, path: "/", maxAge: ACCESS_MS };
// The refresh cookie is only sent to the auth routes that need it.
const refreshOptions: CookieOptions = { ...base, path: "/api/auth", maxAge: REFRESH_MS };

const sign = (data: string) => createHmac("sha256", env.AUTH_SECRET).update(data).digest();
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** A signed `payload.signature` token holding the user id, its session family and an expiry. */
export function signAccessToken(userId: string, now = Date.now(), family = "") {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, sid: family, exp: now + ACCESS_MS }),
  ).toString("base64url");
  return `${payload}.${sign(payload).toString("base64url")}`;
}

/** The user id, session family and issue time, or null when forged, malformed or expired. */
export function verifyAccessToken(
  token: string,
  now = Date.now(),
): { userId: string; family: string; issuedAt: number } | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const { sub, sid, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof sub === "string" && typeof exp === "number" && exp > now
      ? { userId: sub, family: typeof sid === "string" ? sid : "", issuedAt: exp - ACCESS_MS }
      : null;
  } catch {
    return null;
  }
}

/** Reads one cookie; our values are base64url, so no decoding is needed. */
export function readCookie(req: Request, name: string) {
  for (const part of req.headers.cookie?.split(";") ?? []) {
    const eq = part.indexOf("=");
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

async function issue(res: Response, userId: Types.ObjectId, family: string, device: string) {
  const refresh = randomBytes(32).toString("base64url");
  await Session.create({
    userId,
    family,
    device,
    tokenHash: sha256(refresh),
    expiresAt: new Date(Date.now() + REFRESH_MS),
  });
  res.cookie(ACCESS_COOKIE, signAccessToken(userId.toString(), Date.now(), family), accessOptions);
  res.cookie(REFRESH_COOKIE, refresh, refreshOptions);
}

/** Tells the user's open pages their session list changed (Profile, Active sessions). */
export function sessionsChanged(userId: unknown) {
  // Not awaited: the live update must not slow down signing in or out
  void pushTo(userId, "sessions", {});
}

const deviceOf = (req: Request) => (req.get("user-agent") ?? "").slice(0, 200);

/** Starts a new session family on sign-in or sign-up and sets both cookies. */
export async function startSession(req: Request, res: Response, userId: Types.ObjectId) {
  await issue(res, userId, randomUUID(), deviceOf(req));
  sessionsChanged(userId);
}

/** Swaps the refresh token for a new one. Reusing an old token revokes its whole family. */
export async function rotateSession(req: Request, res: Response) {
  const token = readCookie(req, REFRESH_COOKIE);
  if (!token) throw new HttpError(401, "unauthorized", "Sign in to continue");
  const tokenHash = sha256(token);
  const now = new Date();

  // Atomic, so two refreshes with the same token cannot both succeed.
  const current = await Session.findOneAndUpdate(
    { tokenHash, rotatedAt: null },
    { rotatedAt: now, lastUsedAt: now },
  );
  if (!current) {
    // shortcut: two tabs refreshing at the same moment look like reuse and sign the user out;
    // add a few seconds' grace for a just-rotated token if the client hits this.
    const reused = await Session.findOne({ tokenHash });
    if (reused) await Session.deleteMany({ family: reused.family });
    clearCookies(res);
    throw new HttpError(401, "unauthorized", "Your session has ended, sign in again");
  }
  await issue(res, current.userId, current.family, deviceOf(req));
  return current.userId;
}

/** Ends every session of the user, and makes access tokens issued until now stop working. */
export async function endAllSessions(userId: Types.ObjectId) {
  await User.updateOne({ _id: userId }, { sessionsRevokedAt: new Date() });
  await Session.deleteMany({ userId });
  sessionsChanged(userId);
}

/** Ends the session behind the refresh cookie, if any, and clears both cookies. */
export async function endSession(req: Request, res: Response) {
  const token = readCookie(req, REFRESH_COOKIE);
  const session = token && (await Session.findOne({ tokenHash: sha256(token) }));
  if (session) {
    await Session.deleteMany({ family: session.family });
    sessionsChanged(session.userId);
  }
  clearCookies(res);
}

function clearCookies(res: Response) {
  // Express 5 ignores maxAge here; the path must match for the browser to drop the cookie.
  res.clearCookie(ACCESS_COOKIE, accessOptions);
  res.clearCookie(REFRESH_COOKIE, refreshOptions);
}
