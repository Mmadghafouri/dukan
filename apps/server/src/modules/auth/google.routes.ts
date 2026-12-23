import { randomBytes } from "node:crypto";
import { Router, type CookieOptions, type Response } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { env } from "../../lib/env.js";
import { currentUser } from "../../middleware/auth.js";
import { User } from "../users/user.model.js";
import { readCookie, startSession } from "./session.js";
import { notify } from "../notifications/notify.js";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const STATE_COOKIE = "google_state";
const stateOptions: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax", // sent on Google's top-level redirect back to us
  path: "/api/auth/google",
  maxAge: 10 * 60 * 1000,
};

const redirectUri = () => `${env.APP_URL}/api/auth/google/callback`;

const startQuery = z.object({ link: z.literal("1").optional() });
const callbackQuery = z.object({
  code: z.string().max(2048).optional(),
  state: z.string().max(128).optional(),
  error: z.string().max(200).optional(),
});

const idTokenClaims = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
  aud: z.string(),
  exp: z.number(),
  sub: z.string(),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  name: z.string().optional(),
  picture: z.string().optional(),
});

/** Back to the client's sign-in page with a reason it can show. */
const fail = (res: Response, reason: string) =>
  res.redirect(`/signin?error=${encodeURIComponent(reason)}`);
const PROFILE = "/account/profile";
const linkFail = (res: Response, reason: string) =>
  res.redirect(`${PROFILE}?error=${encodeURIComponent(reason)}`);

/** Swaps the code for the user's Google identity, or null when anything doesn't check out. */
async function exchange(code: string) {
  const reply = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!reply.ok) return null;
  const { id_token } = (await reply.json()) as { id_token?: string };
  const payload = id_token?.split(".")[1];
  if (!payload) return null;
  // The token came straight from Google over HTTPS with our secret, so Google's docs
  // let us skip the signature check; the claims are still checked.
  const claims = idTokenClaims.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString()));
  if (!claims.success) return null;
  const c = claims.data;
  return c.aud === env.GOOGLE_CLIENT_ID && c.exp * 1000 > Date.now() ? c : null;
}

export const googleRouter = Router();

googleRouter.get("/", (req, res) => {
  const link = startQuery.safeParse(req.query).data?.link === "1";
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return link ? linkFail(res, "google_off") : fail(res, "google_off");
  }
  const state = randomBytes(24).toString("base64url");
  // The cookie remembers whether this round trip signs in or links Google to the signed-in user.
  res.cookie(STATE_COOKIE, link ? `link.${state}` : state, stateOptions);
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  res.redirect(`${AUTH_URL}?${params}`);
});

googleRouter.get("/callback", async (req, res) => {
  const query = callbackQuery.safeParse(req.query);
  const cookie = readCookie(req, STATE_COOKIE) ?? "";
  res.clearCookie(STATE_COOKIE, stateOptions);
  const link = cookie.startsWith("link.");
  const expected = link ? cookie.slice(5) : cookie;
  const failWith = link ? linkFail : fail;
  if (!query.success || query.data.error) return failWith(res, "google_cancelled");
  const { code, state } = query.data;
  // The state cookie proves this browser started the round trip (stops login CSRF).
  if (!code || !state || !expected || state !== expected) return failWith(res, "google_failed");

  const google = await exchange(code);
  if (!google) return failWith(res, "google_failed");
  const owner = await User.findOne({ googleId: google.sub });

  if (link) {
    const me = (await currentUser(req))?.user;
    if (!me || me.blocked) return fail(res, "signed_out");
    if (owner && !owner._id.equals(me._id)) return linkFail(res, "google_in_use");
    await User.updateOne({ _id: me._id }, { googleId: google.sub });
    return res.redirect(`${PROFILE}?linked=google`);
  }

  const email = google.email_verified ? google.email?.toLowerCase() : undefined;
  let user = owner;
  if (!user && email) {
    const sameEmail = await User.findOne({ email });
    if (sameEmail) {
      // Linking an unconfirmed email would let whoever typed it first into the account.
      if (!sameEmail.emailVerified || sameEmail.googleId) return fail(res, "email_taken");
      sameEmail.googleId = google.sub;
      user = await sameEmail.save();
    }
  }
  if (!user) {
    user = await User.create({
      name: google.name || email?.split("@")[0] || "Google user",
      email,
      emailVerified: !!email,
      googleId: google.sub,
      avatarUrl: google.picture,
    });
  }
  if (user.blocked) return fail(res, "blocked");
  await startSession(req, res, user._id);
  // A first sign-up is not news; a linked or returning account is
  if (user.createdAt < new Date(Date.now() - 60_000)) {
    await notify(user._id, "new_sign_in", { device: req.get("user-agent") ?? "" });
  }
  res.redirect("/");
});

const redirect = (description: string) => ({
  description,
  headers: { Location: { schema: { type: "string" as const } } },
});

export const googlePaths: ZodOpenApiPathsObject = {
  "/api/auth/google": {
    get: {
      summary:
        "Start Google sign-in, or with link=1 link Google to the signed-in account: redirects to Google",
      requestParams: { query: startQuery },
      responses: {
        "302": redirect("To Google, or back with error=google_off when Google is not set up"),
      },
    },
  },
  "/api/auth/google/callback": {
    get: {
      summary:
        "Google sends the browser back here. Signs in, links Google to an account with the same confirmed email, or creates the account; in link mode, links Google to the signed-in user",
      requestParams: { query: callbackQuery },
      responses: {
        "302": redirect(
          "Sign-in: to / (sets the access and refresh cookies), or /signin?error= google_cancelled, google_failed, email_taken (the email's account is not confirmed) or blocked. Link: to /account/profile?linked=google, or /account/profile?error= google_cancelled, google_failed or google_in_use (another account has it); /signin?error=signed_out when not signed in",
        ),
      },
    },
  },
};
