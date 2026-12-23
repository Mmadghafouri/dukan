import { Router } from "express";
import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { ITEMS } from "../../jobs/advance.js";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Category } from "../catalog/category.model.js";
import { notify, packageData } from "../notifications/notify.js";
import { Package, RETURN_REASONS } from "../orders/order.model.js";
import { refundedCents } from "../orders/place.js";
import { rejectReturn } from "../orders/return.js";
import { AdminRequest } from "../requests/admin-request.model.js";
import { CategoryRequest } from "../requests/category-request.model.js";
import { SellerRequest } from "../requests/seller-request.model.js";
import { loadSettings } from "../settings/settings.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { post } from "../wallets/ledger.js";
import { Wallet } from "../wallets/wallet.model.js";
import { Withdrawal } from "../wallets/withdrawals.js";
import { adminErrors, PAGE_SIZE, pageQuery, requireAdmin } from "./admin.js";
import { categoryBody, createCategory } from "./categories.routes.js";

const TYPES = ["seller", "admin", "category", "return", "withdrawal"] as const;
type RequestType = (typeof TYPES)[number];
/** What approving each one does; a new category is added with its own route. */
const APPROVABLE = ["seller", "admin", "return", "withdrawal"] as const;

const objectId = z.string().regex(/^[0-9a-f]{24}$/, "Not an id");
const listQuery = z.object({
  view: z.enum(["waiting", "handled"]).default("waiting"),
  type: z.enum(["all", ...TYPES]).default("all"),
  page: pageQuery,
});

const common = {
  id: z.string().meta({ description: "A return's id is its package's" }),
  at: z.iso.datetime(),
  who: z.object({ name: z.string(), email: z.string().optional() }),
  status: z.string().meta({ description: "The item's own status, e.g. pending or paid_out" }),
  waiting: z.boolean(),
  manual: z.boolean().meta({
    description:
      "Waits for a person: always for a new category, for the rest while auto-processing is off",
  }),
  rejectReason: z.string().optional(),
  handledAt: z.iso.datetime().optional(),
};
const requestRow = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("seller"),
    ...common,
    store: z.string(),
    city: z.string(),
    condition: z.string(),
    categories: z.array(z.string()),
  }),
  z.object({ type: z.literal("admin"), ...common, reason: z.string() }),
  z.object({
    type: z.literal("category"),
    ...common,
    store: z.string(),
    name: z.string().meta({ description: "In the language the seller wrote it in" }),
    locale: z.string(),
    parent: z.object({ id: z.string(), name: z.string() }).optional(),
    note: z.string(),
  }),
  z.object({
    type: z.literal("return"),
    ...common,
    order: z.string(),
    store: z.string(),
    item: z.string(),
    reason: z.enum(RETURN_REASONS),
    details: z.string().optional(),
    refundCents: z.int().meta({ description: "What approving pays back to the buyer's wallet" }),
  }),
  z.object({
    type: z.literal("withdrawal"),
    ...common,
    store: z.string(),
    amountCents: z.int(),
    availableCents: z.int().meta({ description: "The store's available balance now" }),
  }),
]);
type Row = z.infer<typeof requestRow>;

const listResponse = z.object({
  counts: z.record(z.enum(["all", ...TYPES]), z.int()).meta({ description: "In this view" }),
  requests: z.array(requestRow),
  total: z.int(),
  page: z.int(),
  pageSize: z.int(),
});

const actionParams = z.object({ type: z.enum(APPROVABLE), id: objectId });
const rejectParams = z.object({ type: z.enum(TYPES), id: objectId });
const categoryParams = z.object({ id: objectId });
const rejectBody = z.object({
  reason: z.string().trim().min(3, "3 to 300 characters").max(300, "3 to 300 characters"),
});

const lastAt = (history: { at?: Date | null }[]) => history.at(-1)?.at?.toISOString();
const notWaiting = () => new HttpError(409, "not_waiting", "This request was handled already");
const notFound = () => new HttpError(404, "not_found", "No such request");

/** Every request of every type, newest first. */
async function allRequests(locale: Parameters<typeof inLocale>[1]): Promise<Row[]> {
  // shortcut: all five lists are read and merged in memory; page in the database once requests
  // reach the thousands.
  const [sellers, admins, categories, returns, withdrawals, settings] = await Promise.all([
    SellerRequest.find().lean(),
    AdminRequest.find().lean(),
    CategoryRequest.find().lean(),
    Package.find({ returnRequest: { $exists: true } }).lean(),
    Withdrawal.find().lean(),
    loadSettings(),
  ]);
  const userIds = [...sellers, ...admins, ...categories, ...returns].map((r) => r.user);
  const storeIds = [...categories.map((c) => c.store), ...withdrawals.map((w) => w.store)];
  const categoryIds = [
    ...sellers.flatMap((s) => s.categories),
    ...categories.flatMap((c) => (c.parent ? [c.parent] : [])),
  ];
  const [users, stores, cats, wallets] = await Promise.all([
    User.find({ _id: { $in: userIds } }, { name: 1, email: 1 }).lean(),
    Store.find({ _id: { $in: storeIds } }, { name: 1 }).lean(),
    Category.find({ _id: { $in: categoryIds } }, { name: 1 }).lean(),
    Wallet.find({ kind: "seller", owner: { $in: storeIds } }).lean(),
  ]);
  const who = (id: Types.ObjectId) => {
    const u = users.find((x) => x._id.equals(id));
    return { name: u?.name ?? "", email: u?.email ?? undefined };
  };
  const storeName = (id: Types.ObjectId) => stores.find((s) => s._id.equals(id))?.name ?? "";
  const catName = (id: Types.ObjectId) =>
    inLocale(cats.find((c) => c._id.equals(id))?.name ?? {}, locale);
  const auto = settings.autoProcessing;
  const handled = (status: string, history: { at?: Date | null }[]) =>
    status === "pending" ? undefined : lastAt(history);

  return [
    ...sellers.map((r): Row => ({
      type: "seller",
      id: String(r._id),
      at: r.createdAt.toISOString(),
      who: who(r.user),
      status: r.status,
      waiting: r.status === "pending",
      manual: !auto,
      rejectReason: r.rejectReason ?? undefined,
      handledAt: handled(r.status, r.history),
      store: r.name,
      city: r.city,
      condition: r.condition,
      categories: r.categories.map(catName),
    })),
    ...admins.map((r): Row => ({
      type: "admin",
      id: String(r._id),
      at: r.createdAt.toISOString(),
      who: who(r.user),
      status: r.status,
      waiting: r.status === "pending",
      manual: !auto,
      rejectReason: r.rejectReason ?? undefined,
      handledAt: handled(r.status, r.history),
      reason: r.reason,
    })),
    ...categories.map((r): Row => ({
      type: "category",
      id: String(r._id),
      at: r.createdAt.toISOString(),
      who: who(r.user),
      status: r.status,
      waiting: r.status === "pending",
      manual: true,
      rejectReason: r.rejectReason ?? undefined,
      handledAt: r.status === "pending" ? undefined : r.updatedAt.toISOString(),
      store: storeName(r.store),
      name: r.name,
      locale: r.locale,
      parent: r.parent ? { id: String(r.parent), name: catName(r.parent) } : undefined,
      note: r.note,
    })),
    ...returns.map((p): Row => {
      const rr = p.returnRequest!;
      const waiting = rr.status === "pending" || rr.status === "approved";
      return {
        type: "return",
        id: String(p._id),
        at: rr.at.toISOString(),
        who: who(p.user),
        status: rr.status,
        waiting,
        manual: !auto,
        rejectReason: rr.rejectReason ?? undefined,
        handledAt: waiting ? undefined : lastAt(rr.history),
        order: "",
        store: p.storeSnapshot?.name ?? "",
        item: p.items[0]?.title ?? "",
        reason: rr.reason,
        details: rr.details ?? undefined,
        refundCents: p.itemsTotalCents + p.shippingCents - p.discountShareCents - refundedCents(p),
      };
    }),
    ...withdrawals.map((w): Row => ({
      type: "withdrawal",
      id: String(w._id),
      at: w.createdAt.toISOString(),
      who: { name: storeName(w.store) },
      status: w.status,
      waiting: w.status === "pending",
      manual: !auto,
      rejectReason: w.rejectReason ?? undefined,
      handledAt: handled(w.status, w.history),
      store: storeName(w.store),
      amountCents: w.amountCents,
      availableCents: wallets.find((x) => x.owner?.equals(w.store))?.availableCents ?? 0,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

export const adminRequestsRouter = Router();
adminRequestsRouter.use(...requireAdmin);

adminRequestsRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { view, type, page } = req.query as unknown as z.infer<typeof listQuery>;
  const inView = (await allRequests(req.locale)).filter((r) => r.waiting === (view === "waiting"));
  const shown = type === "all" ? inView : inView.filter((r) => r.type === type);
  // Returns name their order: looked up only for the page shown.
  const rows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  for (const r of rows) if (r.type === "return") r.order = String((await packageData(r.id)).order);
  const body: z.infer<typeof listResponse> = {
    counts: Object.fromEntries([
      ["all", inView.length],
      ...TYPES.map((t) => [t, inView.filter((r) => r.type === t).length]),
    ]),
    requests: rows,
    total: shown.length,
    page,
    pageSize: PAGE_SIZE,
  };
  res.json(body);
});

adminRequestsRouter.post(
  "/:type/:id/approve",
  validate({ params: actionParams }),
  async (req, res) => {
    const { type, id } = req.params as z.infer<typeof actionParams>;
    const kind = type === "seller" || type === "admin" ? (`${type}_request` as const) : type;
    const item = ITEMS[kind];
    const state = await item.state(id);
    if (!state) throw notFound();
    // A return is approved and refunded in one go: the button reads Refund.
    if (type === "return" && state === "pending") {
      if (!(await item.move(id, "pending", "approved"))) throw notWaiting();
    }
    const from = type === "return" ? "approved" : "pending";
    if (state !== "pending" && state !== from) throw notWaiting();
    if (!(await item.move(id, from, item.steps[item.steps.indexOf(from) + 1]!))) {
      throw notWaiting();
    }
    res.json({ status: await item.state(id) });
  },
);

adminRequestsRouter.post(
  "/category/:id/add",
  validate({ params: categoryParams, body: categoryBody }),
  async (req, res) => {
    const id = req.params.id as string;
    const request = await CategoryRequest.findById(id);
    if (!request) throw notFound();
    if (request.status !== "pending") throw notWaiting();
    const input = req.body as z.infer<typeof categoryBody>;
    const category = await createCategory(input);
    const added = await CategoryRequest.findOneAndUpdate(
      { _id: id, status: "pending" },
      { status: "added", category: category._id },
    );
    // Another admin handled it meanwhile: the category made here goes again.
    if (!added) {
      await category.deleteOne();
      throw notWaiting();
    }
    await notify(request.user, "category_added", { name: input.name[request.locale] });
    res.status(201).json({ id: String(category._id), slug: category.slug });
  },
);

const rejected = (reason: string) => ({
  status: "rejected",
  rejectReason: reason,
  $push: { history: { status: "rejected", at: new Date() } },
});

/** Turns the request down with the reason and tells the person; false if it was not waiting. */
async function reject(type: RequestType, id: string, reason: string) {
  const pending = { _id: id, status: "pending" as const };
  switch (type) {
    case "seller": {
      const r = await SellerRequest.findOneAndUpdate(pending, rejected(reason));
      if (r) await notify(r.user, "seller_rejected", { store: r.name, reason });
      return !!r;
    }
    case "admin": {
      const r = await AdminRequest.findOneAndUpdate(pending, rejected(reason));
      if (r) await notify(r.user, "admin_rejected", { reason });
      return !!r;
    }
    case "category": {
      const r = await CategoryRequest.findOneAndUpdate(pending, {
        status: "rejected",
        rejectReason: reason,
      });
      if (r) await notify(r.user, "category_rejected", { name: r.name, reason });
      return !!r;
    }
    case "return": {
      if (!(await rejectReturn(id, reason))) return false;
      const pkg = await Package.findById(id, { user: 1 }).orFail();
      await notify(pkg.user, "return_rejected", { ...(await packageData(id)), reason });
      return true;
    }
    case "withdrawal": {
      // The money was taken from the available balance when it was asked for: it goes back.
      const w = await mongoose.connection.transaction(async (session) => {
        const found = await Withdrawal.findOneAndUpdate(pending, rejected(reason), { session });
        if (found) {
          const wallet = { kind: "seller" as const, owner: found.store };
          const ref = { kind: "request" as const, id };
          await post(
            [{ wallet, type: "withdrawal", amountCents: found.amountCents, ref }],
            session,
          );
        }
        return found;
      });
      const store = w && (await Store.findById(w.store, { owner: 1 }).lean());
      if (store?.owner) {
        await notify(store.owner, "withdrawal_rejected", { amountCents: w!.amountCents, reason });
      }
      return !!w;
    }
  }
}

const exists: Record<RequestType, (id: string) => Promise<unknown>> = {
  seller: (id) => SellerRequest.exists({ _id: id }),
  admin: (id) => AdminRequest.exists({ _id: id }),
  category: (id) => CategoryRequest.exists({ _id: id }),
  return: (id) => Package.exists({ _id: id, returnRequest: { $exists: true } }),
  withdrawal: (id) => Withdrawal.exists({ _id: id }),
};

adminRequestsRouter.post(
  "/:type/:id/reject",
  validate({ params: rejectParams, body: rejectBody }),
  async (req, res) => {
    const { type, id } = req.params as z.infer<typeof rejectParams>;
    const { reason } = req.body as z.infer<typeof rejectBody>;
    if (!(await exists[type](id))) throw notFound();
    if (!(await reject(type, id, reason))) throw notWaiting();
    res.json({ status: "rejected" });
  },
);

const requestErrors = {
  ...adminErrors,
  "404": errorResponse("No such request"),
  "409": errorResponse("Handled already (not_waiting)"),
};

export const adminRequestsPaths: ZodOpenApiPathsObject = {
  "/api/admin/requests": {
    get: {
      summary: "Seller, admin, new category, return and withdrawal requests, newest first",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "One page of requests", content: json(listResponse) },
        "400": errorResponse("Invalid query"),
        ...adminErrors,
      },
    },
  },
  "/api/admin/requests/{type}/{id}/approve": {
    post: {
      summary: "Approve a request by hand, with auto-processing on or off, and tell the person",
      description:
        "Seller: opens the store. Admin: makes a Super-admin. Return: approves and refunds the buyer. Withdrawal: pays out.",
      requestParams: { path: actionParams },
      responses: {
        "200": {
          description: "Approved",
          content: json(z.object({ status: z.string() })),
        },
        "400": errorResponse("Invalid input"),
        ...requestErrors,
      },
    },
  },
  "/api/admin/requests/category/{id}/add": {
    post: {
      summary: "Add a seller's requested category, with names in all four languages",
      requestParams: { path: categoryParams },
      requestBody: { content: json(categoryBody) },
      responses: {
        "201": {
          description: "Added",
          content: json(z.object({ id: z.string(), slug: z.string() })),
        },
        "400": errorResponse("A missing name, parent or product type"),
        ...requestErrors,
      },
    },
  },
  "/api/admin/requests/{type}/{id}/reject": {
    post: {
      summary: "Turn a request down with a reason the person sees",
      description:
        "A rejected withdrawal puts the money back in the store's available balance; a rejected return leaves the package delivered.",
      requestParams: { path: rejectParams },
      requestBody: { content: json(rejectBody) },
      responses: {
        "200": {
          description: "Rejected",
          content: json(z.object({ status: z.literal("rejected") })),
        },
        "400": errorResponse("No reason, or one over 300 characters"),
        ...requestErrors,
      },
    },
  },
};
