import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { User } from "../users/user.model.js";
import {
  CATEGORIES,
  EMAIL_CATEGORIES,
  IN_APP_CATEGORIES,
  KINDS,
  Notification,
} from "./notification.model.js";

const notificationView = z
  .object({
    id: z.string(),
    category: z.enum(CATEGORIES),
    kind: z.enum(Object.keys(KINDS) as [keyof typeof KINDS]),
    data: z
      .record(z.string(), z.union([z.string(), z.number()]))
      .meta({ description: "The details the website words the kind with, e.g. order, store" }),
    link: z.string().meta({ example: "/account/orders/SA-10482" }),
    read: z.boolean(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "Notification" });

const listQuery = z.object({
  unread: z.literal("true").optional(),
  category: z.enum(CATEGORIES).optional(),
  before: z
    .string()
    .regex(/^[0-9a-f]{24}$/, "Not a notification id")
    .optional()
    .meta({ description: "The last id of the previous page" }),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const listResponse = z.object({
  notifications: z.array(notificationView),
  unreadCount: z.int().meta({ description: "All unread, whatever the filter" }),
  hasMore: z.boolean(),
});
const idParams = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/, "Not a notification id") });

const switches = <T extends readonly string[]>(keys: T) =>
  z.object(
    Object.fromEntries(keys.map((k) => [k, z.boolean()])) as Record<T[number], z.ZodBoolean>,
  );
const prefsView = z
  .object({
    inApp: switches(IN_APP_CATEGORIES),
    email: switches(EMAIL_CATEGORIES),
  })
  .meta({
    id: "NotificationPrefs",
    description: "Security has no switch: it is always on, in the app and by email",
  });
// Strict, so a Security switch (or a typo) is refused instead of ignored
const prefsBody = z.strictObject({
  inApp: switches(IN_APP_CATEGORIES).partial().strict().optional(),
  email: switches(EMAIL_CATEGORIES).partial().strict().optional(),
});

type Prefs = z.infer<typeof prefsView>;
function prefsOf(user: InstanceType<typeof User>): Prefs {
  const p = user.notificationPrefs;
  return {
    inApp: Object.fromEntries(
      IN_APP_CATEGORIES.map((c) => [c, p?.inApp?.[c] ?? c !== "promotions"]),
    ) as Prefs["inApp"],
    email: Object.fromEntries(
      EMAIL_CATEGORIES.map((c) => [c, p?.email?.[c] ?? true]),
    ) as Prefs["email"],
  };
}

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { unread, category, before, limit } = req.query as unknown as z.infer<typeof listQuery>;
  const user = req.user!._id;
  const found = await Notification.find({
    user,
    ...(unread && { readAt: { $exists: false } }),
    ...(category && { category }),
    ...(before && { _id: { $lt: before } }),
  })
    .sort({ _id: -1 })
    .limit(limit + 1);
  const unreadCount = await Notification.countDocuments({ user, readAt: { $exists: false } });
  const body: z.infer<typeof listResponse> = {
    notifications: found.slice(0, limit).map((n) => ({
      id: String(n._id),
      category: n.category,
      kind: n.kind as keyof typeof KINDS,
      data: n.data as Record<string, string | number>,
      link: n.link,
      read: !!n.readAt,
      createdAt: n.createdAt.toISOString(),
    })),
    unreadCount,
    hasMore: found.length > limit,
  };
  res.json(body);
});

notificationsRouter.post("/read-all", async (req, res) => {
  await Notification.updateMany(
    { user: req.user!._id, readAt: { $exists: false } },
    { readAt: new Date() },
  );
  res.status(204).end();
});

notificationsRouter.post("/:id/read", validate({ params: idParams }), async (req, res) => {
  const { id } = req.params as z.infer<typeof idParams>;
  const user = req.user!._id;
  await Notification.updateOne(
    { _id: id, user, readAt: { $exists: false } },
    { readAt: new Date() },
  );
  if (!(await Notification.exists({ _id: id, user }))) {
    throw new HttpError(404, "not_found", "No such notification");
  }
  res.status(204).end();
});

notificationsRouter.get("/preferences", async (req, res) => {
  const body: Prefs = prefsOf(await User.findById(req.user!._id).orFail());
  res.json(body);
});

notificationsRouter.patch("/preferences", validate({ body: prefsBody }), async (req, res) => {
  const { inApp = {}, email = {} } = req.body as z.infer<typeof prefsBody>;
  const set = {
    ...Object.fromEntries(
      Object.entries(inApp).map(([k, v]) => [`notificationPrefs.inApp.${k}`, v]),
    ),
    ...Object.fromEntries(
      Object.entries(email).map(([k, v]) => [`notificationPrefs.email.${k}`, v]),
    ),
  };
  const user = await User.findByIdAndUpdate(
    req.user!._id,
    { $set: set },
    { returnDocument: "after" },
  );
  const body: Prefs = prefsOf(user!);
  res.json(body);
});

const signIn = errorResponse("Not signed in");

export const notificationsPaths: ZodOpenApiPathsObject = {
  "/api/notifications": {
    get: {
      summary: "The user's notifications, newest first, and the unread count",
      description: "Pages of `limit`: pass the last id as `before` while `hasMore`.",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "A page of notifications", content: json(listResponse) },
        "400": errorResponse("Invalid input"),
        "401": signIn,
      },
    },
  },
  "/api/notifications/read-all": {
    post: {
      summary: "Mark every notification read",
      responses: { "204": { description: "Done" }, "401": signIn },
    },
  },
  "/api/notifications/{id}/read": {
    post: {
      summary: "Mark one notification read",
      requestParams: { path: idParams },
      responses: {
        "204": { description: "Done" },
        "400": errorResponse("Invalid input"),
        "401": signIn,
        "404": errorResponse("Not the user's notification (not_found)"),
      },
    },
  },
  "/api/notifications/preferences": {
    get: {
      summary: "Which categories reach the user in the app and by email",
      responses: {
        "200": { description: "The switches", content: json(prefsView) },
        "401": signIn,
      },
    },
    patch: {
      summary: "Turn categories on or off; Security cannot be turned off",
      requestBody: { content: json(prefsBody) },
      responses: {
        "200": { description: "The switches now", content: json(prefsView) },
        "400": errorResponse("Invalid input, e.g. a Security switch"),
        "401": signIn,
      },
    },
  },
};
