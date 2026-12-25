import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { sendMail } from "../../lib/mailer.js";
import { currentUser, requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import {
  resetLimit,
  sendCodeLimit,
  signinLimit,
  signupLimit,
} from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import { User, type UserDoc } from "../users/user.model.js";
import { publicUser, toPublicUser } from "../users/user.schema.js";
import { codeEmail } from "./code-email.js";
import { checkCode, issueCode, type CodePurpose } from "./email-code.model.js";
import { hashPassword, isCommonPassword, verifyPassword } from "./password.js";
import {
  endAllSessions,
  endSession,
  readCookie,
  REFRESH_COOKIE,
  rotateSession,
  startSession,
} from "./session.js";
import { notify } from "../notifications/notify.js";

export const email = z.email().max(254).toLowerCase();

export const newPassword = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128)
  .refine((p) => !isCommonPassword(p), "This password is too common");
const code = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");

const signupBody = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password: newPassword,
});
const signinBody = z.object({ email, password: z.string().min(1).max(128) });
const emailBody = z.object({ email });
const codeBody = z.object({ code });
const emailCodeBody = z.object({ email, code });
const resetBody = z.object({ email, code, password: newPassword });

const userResponse = z.object({ user: publicUser });
const sessionResponse = z.object({
  user: publicUser.nullable(),
  canRefresh: z.boolean().meta({
    description: "No valid access cookie, but a refresh cookie to try: refresh, then ask again",
  }),
});
export const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export const authRouter = Router();

// Checked when the email is unknown, so a wrong email takes as long as a wrong password.
const dummyHash = hashPassword("dummy password for timing");

/**
 * The first proof that someone owns an email nobody had confirmed: whoever signed up with it
 * before (and the Telegram account and sessions they added) may not be its owner, so they lose it.
 */
async function claimUnconfirmed(user: UserDoc) {
  if (user.emailVerified) return;
  await User.updateOne(
    { _id: user._id },
    { $set: { emailVerified: true }, $unset: { passwordHash: 1, telegramId: 1 } },
  );
  await endAllSessions(user._id);
  user.emailVerified = true;
  user.passwordHash = undefined;
  user.telegramId = undefined;
}

authRouter.post("/signup", validate({ body: signupBody }), signupLimit, async (req, res) => {
  const { name, email, password } = req.body as z.infer<typeof signupBody>;
  try {
    const user = await User.create({ name, email, passwordHash: await hashPassword(password) });
    await startSession(req, res, user._id);
    res.status(201).json({ user: toPublicUser(user) });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw new HttpError(409, "email_taken", "This email already has an account", {
        email: "This email already has an account",
      });
    }
    throw err;
  }
});

authRouter.post("/signin", validate({ body: signinBody }), signinLimit, async (req, res) => {
  const { email, password } = req.body as z.infer<typeof signinBody>;
  const user = await User.findOne({ email }).select("+passwordHash");
  // Same answer, same time, for an unknown email and a wrong password: emails cannot be probed.
  const ok = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
  if (!user?.passwordHash || !ok) {
    throw new HttpError(401, "wrong_credentials", "The email or password is wrong");
  }
  if (user.blocked) throw new HttpError(403, "blocked", "This account is blocked");
  await startSession(req, res, user._id);
  await notify(user._id, "new_sign_in", { device: req.get("user-agent") ?? "" });
  res.json({ user: toPublicUser(user) });
});

authRouter.post("/signout", async (req, res) => {
  await endSession(req, res);
  res.status(204).end();
});

authRouter.post("/refresh", async (req, res) => {
  await rotateSession(req, res);
  res.status(204).end();
});

// Who is signed in, answered 200 for visitors too, so a guest's page load logs no 401s (QA B17).
// Under /api/auth so it sees the refresh cookie; it never rotates it itself: the client's one
// refresh at a time does, or two refreshes at once would look like token reuse.
authRouter.get("/session", async (req, res) => {
  const current = await currentUser(req);
  const user = current && !current.user.blocked ? toPublicUser(current.user) : null;
  res.json({ user, canRefresh: !current && !!readCookie(req, REFRESH_COOKIE) });
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: toPublicUser(req.user!) });
});

/** Issues a code, and emails it only if the account exists, so replies don't reveal accounts. */
export async function sendCode(email: string, purpose: CodePurpose, user: UserDoc | null) {
  const code = await issueCode(email, purpose);
  if (user) await sendMail(codeEmail(purpose, user.locale, { name: user.name, email }, code));
}

function refuseBlocked(user: UserDoc) {
  if (user.blocked) throw new HttpError(403, "blocked", "This account is blocked");
}

authRouter.post("/email/send", requireAuth, sendCodeLimit, async (req, res) => {
  const user = req.user!;
  if (!user.email) throw new HttpError(400, "no_email", "Add an email to your account first");
  if (user.emailVerified) {
    throw new HttpError(409, "already_verified", "This email is already confirmed");
  }
  await sendCode(user.email, "verify", user);
  res.status(204).end();
});

authRouter.post("/email/verify", requireAuth, validate({ body: codeBody }), async (req, res) => {
  const user = req.user!;
  if (!user.email) throw new HttpError(400, "no_email", "Add an email to your account first");
  await checkCode(user.email, "verify", (req.body as z.infer<typeof codeBody>).code);
  user.emailVerified = true;
  await User.updateOne({ _id: user._id }, { emailVerified: true });
  res.json({ user: toPublicUser(user) });
});

authRouter.post("/code/send", validate({ body: emailBody }), sendCodeLimit, async (req, res) => {
  const { email } = req.body as z.infer<typeof emailBody>;
  await sendCode(email, "signin", await User.findOne({ email }));
  res.status(204).end();
});

authRouter.post(
  "/code/verify",
  validate({ body: emailCodeBody }),
  signinLimit,
  async (req, res) => {
    const { email, code } = req.body as z.infer<typeof emailCodeBody>;
    await checkCode(email, "signin", code);
    const user = await User.findOne({ email });
    // Only reachable by guessing a code nobody was sent.
    if (!user)
      throw new HttpError(400, "wrong_code", "The code is wrong", { code: "The code is wrong" });
    refuseBlocked(user);
    await claimUnconfirmed(user);
    await startSession(req, res, user._id);
    await notify(user._id, "new_sign_in", { device: req.get("user-agent") ?? "" });
    res.json({ user: toPublicUser(user) });
  },
);

authRouter.post(
  "/password/forgot",
  validate({ body: emailBody }),
  sendCodeLimit,
  async (req, res) => {
    const { email } = req.body as z.infer<typeof emailBody>;
    await sendCode(email, "reset", await User.findOne({ email }));
    res.status(204).end();
  },
);

authRouter.post("/password/reset", validate({ body: resetBody }), resetLimit, async (req, res) => {
  const { email, code, password } = req.body as z.infer<typeof resetBody>;
  await checkCode(email, "reset", code);
  const user = await User.findOne({ email });
  if (!user)
    throw new HttpError(400, "wrong_code", "The code is wrong", { code: "The code is wrong" });
  refuseBlocked(user);
  await claimUnconfirmed(user);
  user.passwordHash = await hashPassword(password);
  await user.save();
  await endAllSessions(user._id);
  await startSession(req, res, user._id);
  await notify(user._id, "password_changed", {});
  res.json({ user: toPublicUser(user) });
});

const cookiesNote = "Sets the access and refresh cookies.";
const tooMany = "Too many tries from this IP or for this email; see Retry-After";
const codeErrors = {
  "400": errorResponse("A field is not valid, the code is wrong (with tries left) or has expired"),
  "429": errorResponse(`${tooMany}, or 5 wrong codes: send a new one`),
};
const sendErrors = {
  "400": errorResponse("A field is not valid"),
  "429": errorResponse(`${tooMany}, or a code was sent under 60 s ago (resend_wait)`),
};

export const authPaths: ZodOpenApiPathsObject = {
  "/api/auth/signup": {
    post: {
      summary: "Create an account with email and password, and sign in",
      requestBody: { content: json(signupBody) },
      responses: {
        "201": { description: `Signed up. ${cookiesNote}`, content: json(userResponse) },
        "400": errorResponse("A field is not valid, or the password is too weak"),
        "409": errorResponse("The email already has an account"),
      },
    },
  },
  "/api/auth/signin": {
    post: {
      summary: "Sign in with email and password",
      requestBody: { content: json(signinBody) },
      responses: {
        "200": { description: `Signed in. ${cookiesNote}`, content: json(userResponse) },
        "400": errorResponse("A field is not valid"),
        "401": errorResponse("The email or password is wrong"),
        "403": errorResponse("The account is blocked"),
        "429": errorResponse(tooMany),
      },
    },
  },
  "/api/auth/signout": {
    post: {
      summary: "Sign out this session and clear the cookies",
      responses: { "204": { description: "Signed out" } },
    },
  },
  "/api/auth/refresh": {
    post: {
      summary: "Swap the refresh cookie for new cookies",
      responses: {
        "204": { description: `Refreshed. ${cookiesNote}` },
        "401": errorResponse("No refresh cookie, or the session has ended"),
      },
    },
  },
  "/api/auth/session": {
    get: {
      summary: "The signed-in user, or null for a visitor; never 401",
      responses: { "200": { description: "The session", content: json(sessionResponse) } },
    },
  },
  "/api/auth/me": {
    get: {
      summary: "The signed-in user",
      responses: {
        "200": { description: "The user", content: json(userResponse) },
        "401": errorResponse("Not signed in"),
        "403": errorResponse("The account is blocked"),
      },
    },
  },
  "/api/auth/email/send": {
    post: {
      summary: "Email a 6-digit code to confirm the signed-in user's email",
      responses: {
        "204": { description: "Sent" },
        "400": errorResponse("The account has no email"),
        "401": errorResponse("Not signed in"),
        "409": errorResponse("The email is already confirmed"),
        "429": sendErrors["429"],
      },
    },
  },
  "/api/auth/email/verify": {
    post: {
      summary: "Confirm the signed-in user's email with the emailed code",
      requestBody: { content: json(codeBody) },
      responses: {
        "200": { description: "Confirmed", content: json(userResponse) },
        "401": errorResponse("Not signed in"),
        ...codeErrors,
      },
    },
  },
  "/api/auth/code/send": {
    post: {
      summary: "Email a sign-in code (answers 204 whether or not the account exists)",
      requestBody: { content: json(emailBody) },
      responses: { "204": { description: "Sent if the account exists" }, ...sendErrors },
    },
  },
  "/api/auth/code/verify": {
    post: {
      summary: "Sign in with an emailed code",
      requestBody: { content: json(emailCodeBody) },
      responses: {
        "200": { description: `Signed in. ${cookiesNote}`, content: json(userResponse) },
        "403": errorResponse("The account is blocked"),
        ...codeErrors,
      },
    },
  },
  "/api/auth/password/forgot": {
    post: {
      summary: "Email a password reset code (answers 204 whether or not the account exists)",
      requestBody: { content: json(emailBody) },
      responses: { "204": { description: "Sent if the account exists" }, ...sendErrors },
    },
  },
  "/api/auth/password/reset": {
    post: {
      summary: "Set a new password with the reset code; signs out every other session",
      requestBody: { content: json(resetBody) },
      responses: {
        "200": {
          description: `Password set and signed in. ${cookiesNote}`,
          content: json(userResponse),
        },
        "403": errorResponse("The account is blocked"),
        ...codeErrors,
      },
    },
  },
};
