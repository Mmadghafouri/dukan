import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { User } from "../users/user.model.js";
import { publicUser, toPublicUser } from "../users/user.schema.js";
import { hashPassword, isCommonPassword, verifyPassword } from "./password.js";
import { endSession, rotateSession, startSession } from "./session.js";

const email = z.email().max(254).toLowerCase();

const signupBody = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .max(128)
    .refine((p) => !isCommonPassword(p), "This password is too common"),
});

const signinBody = z.object({ email, password: z.string().min(1).max(128) });

const userResponse = z.object({ user: publicUser });
const json = (schema: z.ZodType) => ({ "application/json": { schema } });

export const authRouter = Router();

authRouter.post("/signup", validate({ body: signupBody }), async (req, res) => {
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

authRouter.post("/signin", validate({ body: signinBody }), async (req, res) => {
  const { email, password } = req.body as z.infer<typeof signinBody>;
  const user = await User.findOne({ email }).select("+passwordHash");
  // One answer for an unknown email and a wrong password, so emails can't be probed.
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    throw new HttpError(401, "wrong_credentials", "The email or password is wrong");
  }
  if (user.blocked) throw new HttpError(403, "blocked", "This account is blocked");
  await startSession(req, res, user._id);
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

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: toPublicUser(req.user!) });
});

const cookiesNote = "Sets the access and refresh cookies.";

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
};
