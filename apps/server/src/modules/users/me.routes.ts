import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { imageBody, imageErrors, imageRequest, storeImage } from "../uploads/uploads.routes.js";
import { HttpError } from "../../middleware/errors.js";
import { uploadLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import { email, json, newPassword, sendCode } from "../auth/auth.routes.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { Session } from "../auth/session.model.js";
import { checkTelegram, telegramBody, type TelegramBody } from "../auth/telegram.routes.js";
import { endAllSessions, startSession } from "../auth/session.js";
import { LOCALES, User, type UserDoc } from "./user.model.js";
import { publicUser, toPublicUser } from "./user.schema.js";
import { notify } from "../notifications/notify.js";

const patchBody = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  locale: z.enum(LOCALES).optional(),
  email: email.optional(),
  password: newPassword.optional(),
  // Needed to change the email or password of an account that has a password.
  currentPassword: z.string().min(1).max(128).optional(),
  // POST /api/me/avatar sets a new photo.
  removeAvatar: z.literal(true).optional(),
});
const sessionParams = z.object({ id: z.string().min(1).max(64) });

const meResponse = z.object({
  user: publicUser,
  hasPassword: z.boolean(),
  google: z.boolean(),
  telegram: z.boolean(),
});
const providerParams = z.object({ provider: z.enum(["google", "telegram"]) });
const sessionsResponse = z.object({
  sessions: z.array(
    z.object({
      id: z.string(),
      device: z.string(),
      lastUsedAt: z.iso.datetime(),
      current: z.boolean(),
    }),
  ),
});

const me = (user: UserDoc) => ({
  user: toPublicUser(user),
  hasPassword: !!user.passwordHash,
  google: !!user.googleId,
  telegram: !!user.telegramId,
});
const loadMe = (user: UserDoc) => User.findById(user._id).select("+passwordHash").orFail();

export const meRouter = Router();
meRouter.use(requireAuth);

meRouter.get("/", async (req, res) => {
  res.json(me(await loadMe(req.user!)));
});

meRouter.patch("/", validate({ body: patchBody }), async (req, res) => {
  const body = req.body as z.infer<typeof patchBody>;
  const user = await loadMe(req.user!);
  const emailChanged = body.email !== undefined && body.email !== user.email;

  // A stolen session alone must not be enough to take the account over.
  if ((emailChanged || body.password) && user.passwordHash) {
    const ok =
      body.currentPassword && (await verifyPassword(body.currentPassword, user.passwordHash));
    if (!ok) {
      throw new HttpError(400, "wrong_password", "The current password is wrong", {
        currentPassword: "The current password is wrong",
      });
    }
  }

  if (body.name !== undefined) user.name = body.name;
  if (body.locale !== undefined) user.locale = body.locale;
  if (body.removeAvatar) user.avatarUrl = undefined;
  if (emailChanged) {
    user.email = body.email;
    user.emailVerified = false;
  }
  if (body.password) user.passwordHash = await hashPassword(body.password);

  try {
    await user.save();
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      const message =
        "This email is used by another account. Sign in with it to link your accounts.";
      throw new HttpError(409, "email_taken", message, { email: message });
    }
    throw err;
  }

  if (emailChanged) await sendCode(user.email!, "verify", user);
  if (body.password) {
    // Same as a reset: every other device signs out, this one gets a fresh session.
    await endAllSessions(user._id);
    await startSession(req, res, user._id);
    await notify(user._id, "password_changed", {});
  }
  res.json(me(user));
});

meRouter.post("/avatar", uploadLimit, imageBody, async (req, res) => {
  const url = await storeImage(req, `avatars/${req.user!.id}`);
  const user = await loadMe(req.user!);
  user.avatarUrl = url;
  res.json(me(await user.save()));
});

meRouter.post("/telegram", validate({ body: telegramBody }), async (req, res) => {
  const data = req.body as TelegramBody;
  checkTelegram(data);
  const user = await loadMe(req.user!);
  const telegramId = String(data.id);
  if (await User.exists({ telegramId, _id: { $ne: user._id } })) {
    throw new HttpError(
      409,
      "telegram_in_use",
      "This Telegram account is linked to another account",
    );
  }
  user.telegramId = telegramId;
  res.json(me(await user.save()));
});

meRouter.delete("/:provider", validate({ params: providerParams }), async (req, res) => {
  const { provider } = req.params as z.infer<typeof providerParams>;
  const user = await loadMe(req.user!);
  // An email always works through an emailed code; otherwise the other provider must stay.
  const other = provider === "google" ? user.telegramId : user.googleId;
  if (!user.email && !other) {
    throw new HttpError(
      409,
      "last_method",
      "This is your only way to sign in. Add an email or link another account first.",
    );
  }
  user.set(provider === "google" ? "googleId" : "telegramId", undefined);
  res.json(me(await user.save()));
});

meRouter.get("/sessions", async (req, res) => {
  // One live (not yet rotated) token per signed-in device.
  const live = await Session.find({
    userId: req.user!._id,
    rotatedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ lastUsedAt: -1 });
  res.json({
    sessions: live.map((s) => ({
      id: s.family,
      device: s.device,
      lastUsedAt: s.lastUsedAt.toISOString(),
      current: s.family === req.sessionFamily,
    })),
  });
});

meRouter.delete("/sessions/:id", validate({ params: sessionParams }), async (req, res) => {
  const { id } = req.params as z.infer<typeof sessionParams>;
  // shortcut: the ended device keeps its current access token for up to 15 minutes;
  // check the session in requireAuth if instant sign-out is ever needed.
  const { deletedCount } = await Session.deleteMany({ userId: req.user!._id, family: id });
  if (!deletedCount) throw new HttpError(404, "not_found", "This session has already ended");
  res.status(204).end();
});

const notSignedIn = errorResponse("Not signed in");
const blocked = errorResponse("The account is blocked");

export const mePaths: ZodOpenApiPathsObject = {
  "/api/me": {
    get: {
      summary: "The signed-in user's profile",
      responses: {
        "200": { description: "The profile", content: json(meResponse) },
        "401": notSignedIn,
        "403": blocked,
      },
    },
    patch: {
      summary:
        "Change name, locale, email or password, or remove the photo. A new email must be confirmed again (a code is emailed); a new password signs out every other session",
      requestBody: { content: json(patchBody) },
      responses: {
        "200": { description: "Saved", content: json(meResponse) },
        "400": errorResponse("A field is not valid, or the current password is wrong"),
        "401": notSignedIn,
        "403": blocked,
        "409": errorResponse("The email is used by another account"),
      },
    },
  },
  "/api/me/avatar": {
    post: {
      summary: "Upload a new avatar and save its URL on the profile",
      requestBody: imageRequest,
      responses: {
        "200": { description: "Saved", content: json(meResponse) },
        ...imageErrors,
        "403": blocked,
      },
    },
  },
  "/api/me/telegram": {
    post: {
      summary: "Link Telegram to the signed-in account, with the Login Widget's data",
      requestBody: { content: json(telegramBody) },
      responses: {
        "200": { description: "Linked", content: json(meResponse) },
        "400": errorResponse("A field is not valid"),
        "401": errorResponse("Not signed in, or Telegram could not confirm the data"),
        "403": blocked,
        "409": errorResponse("This Telegram account is linked to another account"),
        "503": errorResponse("Telegram sign-in is not set up"),
      },
    },
  },
  "/api/me/{provider}": {
    delete: {
      summary:
        "Unlink Google or Telegram (link Google with GET /api/auth/google?link=1); the last way to sign in cannot be removed",
      requestParams: { path: providerParams },
      responses: {
        "200": { description: "Unlinked", content: json(meResponse) },
        "401": notSignedIn,
        "403": blocked,
        "409": errorResponse("It is the account's only way to sign in"),
      },
    },
  },
  "/api/me/sessions": {
    get: {
      summary: "The devices signed in to this account; `current` marks this one",
      responses: {
        "200": { description: "The sessions", content: json(sessionsResponse) },
        "401": notSignedIn,
        "403": blocked,
      },
    },
  },
  "/api/me/sessions/{id}": {
    delete: {
      summary: "Sign one device out",
      requestParams: { path: sessionParams },
      responses: {
        "204": { description: "Signed out" },
        "401": notSignedIn,
        "403": blocked,
        "404": errorResponse("No such session"),
      },
    },
  },
};
