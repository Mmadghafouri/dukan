import { Router, type Request } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { Address } from "../addresses/address.model.js";
import { json, sendCode } from "../auth/auth.routes.js";
import { endAllSessions } from "../auth/session.js";
import { Order } from "../orders/order.model.js";
import { Store } from "../stores/store.model.js";
import { ROLES, User, type UserDoc } from "../users/user.model.js";
import {
  adminErrors,
  assertNotProtected,
  idParams,
  PAGE_SIZE,
  pageQuery,
  requireAdmin,
  searchRegex,
} from "./admin.js";

const TYPES = ["all", "buyers", "sellers", "admins", "blocked"] as const;
type UserType = (typeof TYPES)[number];

/** Each list filter as a query; Buyers are people with neither Seller nor Super-admin. */
const FILTERS: Record<UserType, object> = {
  all: {},
  buyers: { roles: { $nin: ["seller", "superadmin"] } },
  sellers: { roles: "seller" },
  admins: { roles: "superadmin" },
  blocked: { blocked: true },
};

const listQuery = z.object({
  q: z.string().trim().max(100).optional().meta({ description: "Name or email" }),
  type: z.enum(TYPES).default("all"),
  page: pageQuery,
});

const adminUser = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().optional(),
  emailVerified: z.boolean(),
  avatarUrl: z.string().optional(),
  roles: z.array(z.enum(ROLES)),
  joinedAt: z.iso.datetime(),
  lastActiveAt: z.iso.datetime().optional(),
  signedInWith: z
    .array(z.enum(["password", "google", "telegram", "email_code"]))
    .meta({ description: "email_code alone when the account has no password or linked login" }),
  phone: z.string().optional().meta({ description: "From their first saved address" }),
  orders: z.int(),
  spentCents: z.int(),
  store: z
    .object({ id: z.string(), name: z.string(), slug: z.string(), since: z.iso.datetime() })
    .optional(),
  blocked: z.boolean(),
  blockReason: z.string().optional(),
  protected: z
    .boolean()
    .meta({ description: "The Owner admin or a demo account: other admins cannot change it" }),
});
type AdminUser = z.infer<typeof adminUser>;

const listResponse = z.object({
  counts: z.record(z.enum(TYPES), z.int()),
  users: z.array(adminUser),
  total: z.int(),
  page: z.int(),
  pageSize: z.int(),
});

const blockBody = z.object({
  reason: z.string().trim().min(3, "3 to 200 characters").max(200, "3 to 200 characters"),
});

type Listed = Pick<
  UserDoc,
  | "_id"
  | "name"
  | "email"
  | "emailVerified"
  | "avatarUrl"
  | "roles"
  | "createdAt"
  | "lastActiveAt"
  | "googleId"
  | "telegramId"
  | "blocked"
  | "blockReason"
  | "isOwner"
  | "isSeed"
> & { passwordHash?: string | null };

/** The rows the list and the detail send, with each person's orders, store and phone. */
async function rows(users: Listed[]): Promise<AdminUser[]> {
  const ids = users.map((u) => u._id);
  const [stores, orders, addresses] = await Promise.all([
    Store.find({ owner: { $in: ids } }, { name: 1, slug: 1, owner: 1, createdAt: 1 }).lean(),
    Order.aggregate<{ _id: Types.ObjectId; n: number; cents: number }>([
      { $match: { user: { $in: ids } } },
      { $group: { _id: "$user", n: { $sum: 1 }, cents: { $sum: "$totalCents" } } },
    ]),
    Address.find({ user: { $in: ids } }, { user: 1, phone: 1 })
      .sort({ _id: 1 })
      .lean(),
  ]);
  return users.map((u) => {
    const store = stores.find((s) => s.owner?.equals(u._id));
    const bought = orders.find((o) => o._id.equals(u._id));
    const signedInWith = [
      ...(u.passwordHash ? (["password"] as const) : []),
      ...(u.googleId ? (["google"] as const) : []),
      ...(u.telegramId ? (["telegram"] as const) : []),
    ];
    return {
      id: String(u._id),
      name: u.name,
      email: u.email ?? undefined,
      emailVerified: u.emailVerified,
      avatarUrl: u.avatarUrl ?? undefined,
      roles: u.roles,
      joinedAt: u.createdAt.toISOString(),
      lastActiveAt: u.lastActiveAt?.toISOString(),
      signedInWith: signedInWith.length ? signedInWith : ["email_code"],
      phone: addresses.find((a) => a.user.equals(u._id))?.phone,
      orders: bought?.n ?? 0,
      spentCents: bought?.cents ?? 0,
      store: store && {
        id: String(store._id),
        name: store.name,
        slug: store.slug ?? "",
        since: store.createdAt.toISOString(),
      },
      blocked: u.blocked,
      blockReason: u.blocked ? (u.blockReason ?? undefined) : undefined,
      protected: !!(u.isOwner || u.isSeed),
    };
  });
}

const findUsers = (filter: object) => User.find(filter).select("+passwordHash").lean<Listed[]>();

async function oneRow(id: string) {
  const [user] = await findUsers({ _id: id });
  if (!user) throw new HttpError(404, "not_found", "No such account");
  return (await rows([user]))[0]!;
}

/** The account an action is on, after the protected-account and own-account rules. */
async function target(req: Request, ownRule?: string) {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, "not_found", "No such account");
  assertNotProtected(user, req);
  if (ownRule && user._id.equals(req.user!._id)) {
    throw new HttpError(409, "own_account", ownRule);
  }
  return user;
}

export const adminUsersRouter = Router();
adminUsersRouter.use(...requireAdmin);

adminUsersRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { q, type, page } = req.query as unknown as z.infer<typeof listQuery>;
  const re = q ? searchRegex(q) : undefined;
  const search = re ? { $or: [{ name: re }, { email: re }] } : {};
  const [counts, users] = await Promise.all([
    Promise.all(TYPES.map((t) => User.countDocuments({ ...search, ...FILTERS[t] }))),
    User.find({ ...search, ...FILTERS[type] })
      .select("+passwordHash")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean<Listed[]>(),
  ]);
  const body: z.infer<typeof listResponse> = {
    counts: Object.fromEntries(TYPES.map((t, i) => [t, counts[i]!])) as Record<UserType, number>,
    users: await rows(users),
    total: counts[TYPES.indexOf(type)]!,
    page,
    pageSize: PAGE_SIZE,
  };
  res.json(body);
});

adminUsersRouter.get("/:id", validate({ params: idParams }), async (req, res) => {
  res.json(await oneRow(req.params.id as string));
});

adminUsersRouter.post("/:id/password-reset", validate({ params: idParams }), async (req, res) => {
  const user = await target(req);
  if (!user.email) {
    throw new HttpError(409, "no_email", "This account signs in with Telegram and has no email");
  }
  // The same code email as Forgot password; resending within 60 s answers 429 resend_wait.
  await sendCode(user.email, "reset", user);
  res.status(204).end();
});

adminUsersRouter.post(
  "/:id/block",
  validate({ params: idParams, body: blockBody }),
  async (req, res) => {
    const user = await target(req, "You cannot block your own account");
    const { reason } = req.body as z.infer<typeof blockBody>;
    await User.updateOne({ _id: user._id }, { blocked: true, blockReason: reason });
    // Signs them out everywhere at once; requireAuth refuses a blocked account anyway.
    await endAllSessions(user._id);
    res.json(await oneRow(String(user._id)));
  },
);

adminUsersRouter.post("/:id/unblock", validate({ params: idParams }), async (req, res) => {
  const user = await target(req);
  await User.updateOne({ _id: user._id }, { blocked: false, $unset: { blockReason: 1 } });
  res.json(await oneRow(String(user._id)));
});

adminUsersRouter.post("/:id/demote", validate({ params: idParams }), async (req, res) => {
  const user = await target(req, "You cannot remove your own Super-admin role");
  await User.updateOne({ _id: user._id }, { $pull: { roles: "superadmin" } });
  res.json(await oneRow(String(user._id)));
});

const userErrors = {
  ...adminErrors,
  "403": errorResponse(
    "Not a Super-admin, the account is blocked, or the target is the Owner admin or a demo account (protected_account)",
  ),
  "404": errorResponse("No such account"),
};
const done = (description: string) => ({ description, content: json(adminUser) });

export const adminUsersPaths: ZodOpenApiPathsObject = {
  "/api/admin/users": {
    get: {
      summary: "Every account, newest first, with search, type counts and account facts",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "One page of accounts", content: json(listResponse) },
        "400": errorResponse("Invalid query"),
        ...adminErrors,
      },
    },
  },
  "/api/admin/users/{id}": {
    get: {
      summary: "One account",
      requestParams: { path: idParams },
      responses: { "200": done("The account"), ...adminErrors, "404": userErrors["404"] },
    },
  },
  "/api/admin/users/{id}/password-reset": {
    post: {
      summary: "Email the person a password reset code, as Forgot password does",
      requestParams: { path: idParams },
      responses: {
        "204": { description: "Sent" },
        ...userErrors,
        "409": errorResponse("The account has no email (no_email)"),
        "429": errorResponse("A code was sent less than 60 s ago (resend_wait)"),
      },
    },
  },
  "/api/admin/users/{id}/block": {
    post: {
      summary: "Block an account with a reason and sign it out everywhere",
      requestParams: { path: idParams },
      requestBody: { content: json(blockBody) },
      responses: {
        "200": done("Blocked"),
        "400": errorResponse("No reason, or a reason over 200 characters"),
        ...userErrors,
        "409": errorResponse("Your own account (own_account)"),
      },
    },
  },
  "/api/admin/users/{id}/unblock": {
    post: {
      summary: "Unblock an account",
      requestParams: { path: idParams },
      responses: { "200": done("Unblocked"), ...userErrors },
    },
  },
  "/api/admin/users/{id}/demote": {
    post: {
      summary: "Take the Super-admin role away; Super-admins manage each other",
      requestParams: { path: idParams },
      responses: {
        "200": done("Demoted"),
        ...userErrors,
        "409": errorResponse("Your own account (own_account)"),
      },
    },
  },
};
