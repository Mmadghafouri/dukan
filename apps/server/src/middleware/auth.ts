import type { RequestHandler } from "express";
import { ACCESS_COOKIE, readCookie, verifyAccessToken } from "../modules/auth/session.js";
import { User, type Role, type UserDoc } from "../modules/users/user.model.js";
import { HttpError } from "./errors.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by requireAuth. */
      user?: UserDoc;
    }
  }
}

const HOUR = 60 * 60 * 1000;

/** Lets the request through only with a valid access cookie for an account that is not blocked. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token = readCookie(req, ACCESS_COOKIE);
  const userId = token && verifyAccessToken(token);
  const user = userId ? await User.findById(userId) : null;
  if (!user) throw new HttpError(401, "unauthorized", "Sign in to continue");
  if (user.blocked) throw new HttpError(403, "blocked", "This account is blocked");

  // Written at most once an hour, so active users don't cost a write per request.
  const now = new Date();
  if (!user.lastActiveAt || now.getTime() - user.lastActiveAt.getTime() > HOUR) {
    user.lastActiveAt = now;
    await User.updateOne({ _id: user._id }, { lastActiveAt: now });
  }
  req.user = user;
  next();
};

/** Use after requireAuth. */
export function requireRole(role: Role): RequestHandler {
  return (req, _res, next) => {
    if (!req.user?.roles.includes(role)) {
      throw new HttpError(403, "forbidden", "You don't have access to this");
    }
    next();
  };
}
