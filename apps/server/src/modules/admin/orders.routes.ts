import { Router } from "express";
import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { ITEMS, startProcessing } from "../../jobs/advance.js";
import { errorResponse } from "../../lib/openapi.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { notify, packageData } from "../notifications/notify.js";
import { cancelPackage } from "../orders/cancel.js";
import {
  Order,
  Package,
  PACKAGE_STATUSES,
  REFUND_REASONS,
  type PackageStatus,
} from "../orders/order.model.js";
import { earningCents, refundedCents } from "../orders/place.js";
import { packageLabels } from "../seller/seller.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { post, type Posting } from "../wallets/ledger.js";
import { adminErrors, idParams, PAGE_SIZE, pageQuery, requireAdmin, searchRegex } from "./admin.js";

const ORDER_STATES = [
  "paid",
  "checking",
  "sending",
  "partly_delivered",
  "delivered",
  "cancelled",
  "return_requested",
  "returned",
] as const;
type OrderState = (typeof ORDER_STATES)[number];

const listQuery = z.object({
  q: z.string().trim().max(100).optional().meta({ description: "Order number, buyer or seller" }),
  status: z.enum(["all", ...ORDER_STATES]).default("all"),
  page: pageQuery,
});
const listResponse = z.object({
  counts: z.record(z.enum(["all", ...ORDER_STATES]), z.int()),
  orders: z.array(
    z.object({
      number: z.string(),
      placedAt: z.iso.datetime(),
      buyer: z.string(),
      packages: z.array(z.object({ store: z.string(), status: z.enum(PACKAGE_STATUSES) })),
      totalCents: z.int(),
      status: z.enum(ORDER_STATES),
    }),
  ),
  total: z.int(),
  page: z.int(),
  pageSize: z.int(),
});

const numberParams = z.object({ number: z.string().regex(/^SA-\d+$/, "Not an order number") });
const adminPackage = z.object({
  id: z.string(),
  label: z.string().meta({ description: "PK-10482-1" }),
  store: z.object({ name: z.string(), slug: z.string().optional() }),
  items: z.array(
    z.object({
      title: z.string(),
      image: z.string().optional(),
      options: z.array(z.object({ label: z.string(), value: z.string() })),
      condition: z.string().optional(),
      grade: z.string().optional(),
      priceCents: z.int(),
      quantity: z.int(),
    }),
  ),
  itemsTotalCents: z.int(),
  shippingCents: z.int(),
  discountShareCents: z.int(),
  status: z.enum(PACKAGE_STATUSES),
  steps: z.array(z.object({ status: z.enum(PACKAGE_STATUSES), at: z.iso.datetime() })),
  next: z
    .enum(["checking", "sending", "delivered"])
    .optional()
    .meta({ description: "The step an admin can move it to" }),
  cancellable: z.boolean().meta({ description: "Paid or Checking" }),
  refundedCents: z.int(),
  refundableCents: z.int().meta({
    description:
      "What the buyer paid for it, less refunds; for a seller's package, at most its earning",
  }),
});
const orderResponse = z.object({
  number: z.string(),
  placedAt: z.iso.datetime(),
  buyer: z.object({
    name: z.string(),
    email: z.string().optional(),
    orders: z.int().meta({ description: "Orders they placed in all" }),
    store: z.string().optional().meta({ description: "Their store, when they sell" }),
  }),
  address: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  payment: z.object({
    itemsTotalCents: z.int(),
    shippingCents: z.int(),
    discount: z.object({ code: z.string(), cents: z.int() }).optional(),
    totalCents: z.int(),
    walletCents: z.int(),
    cardCents: z.int(),
    refundedCents: z.int(),
  }),
  packages: z.array(adminPackage),
  activity: z
    .array(
      z.object({
        kind: z.enum(["placed", "status", "refund"]),
        package: z.int().optional().meta({ description: "Its number in the order, from 1" }),
        status: z.enum(PACKAGE_STATUSES).optional(),
        amountCents: z.int().optional(),
        reason: z.enum(REFUND_REASONS).optional(),
        by: z.string().optional().meta({ description: "Who did it; none for auto-processing" }),
        at: z.iso.datetime(),
      }),
    )
    .meta({ description: "Newest first" }),
});

const stepBody = z.object({ to: z.enum(["checking", "sending", "delivered"]) });
const refundBody = z.object({
  amountCents: z.int().min(1, "Enter an amount"),
  reason: z.enum(REFUND_REASONS),
});

/** One label for an order from its packages' statuses, as the admin Orders list shows it. */
export function orderState(statuses: PackageStatus[]): OrderState {
  if (statuses.includes("return_requested")) return "return_requested";
  // Cancelled packages don't count while others go on.
  const open = statuses.filter((s) => s !== "cancelled");
  const live = open.length ? open : statuses;
  if (live.every((s) => s === live[0])) return live[0]!;
  if (live.some((s) => s === "delivered" || s === "returned")) return "partly_delivered";
  return (["sending", "checking", "paid"] as const).find((s) => live.includes(s)) ?? "paid";
}

const paidFor = (p: {
  itemsTotalCents: number;
  shippingCents: number;
  discountShareCents: number;
}) => p.itemsTotalCents + p.shippingCents - p.discountShareCents;
// The steps auto-processing walks, as ITEMS.package has them.
const STEPS = ["paid", "checking", "sending", "delivered"] as const;
const ENDED: PackageStatus[] = ["cancelled", "returned"];

/**
 * What is left to refund: what the buyer paid, less earlier refunds; a seller's package no more
 * than its earning, which pays the refund (the commission stays the platform's to give back).
 */
const refundable = (
  p: Parameters<typeof paidFor>[0] &
    Parameters<typeof earningCents>[0] & {
      status: PackageStatus;
      storeSnapshot?: { isPlatform?: boolean | null } | null;
      refunds: { amountCents: number }[];
    },
) =>
  ENDED.includes(p.status)
    ? 0
    : (p.storeSnapshot?.isPlatform ? paidFor(p) : Math.min(paidFor(p), earningCents(p))) -
      refundedCents(p);

const noPackage = () => new HttpError(404, "not_found", "No such package");

export const adminOrdersRouter = Router();
adminOrdersRouter.use(...requireAdmin);

adminOrdersRouter.get("/orders", validate({ query: listQuery }), async (req, res) => {
  const { q, status, page } = req.query as unknown as z.infer<typeof listQuery>;
  // shortcut: every order's state is worked out in memory; move it into an aggregation once
  // orders reach the tens of thousands.
  const [orders, pkgs] = await Promise.all([
    Order.find({}, { number: 1, user: 1, totalCents: 1, createdAt: 1 })
      .sort({ createdAt: -1, _id: -1 })
      .lean(),
    Package.find({}, { order: 1, status: 1, "storeSnapshot.name": 1 }).sort({ _id: 1 }).lean(),
  ]);
  const buyers = await User.find({ _id: { $in: orders.map((o) => o.user) } }, { name: 1 }).lean();
  const nameOf = new Map(buyers.map((u) => [String(u._id), u.name]));
  const byOrder = new Map<string, typeof pkgs>();
  for (const p of pkgs) byOrder.set(String(p.order), [...(byOrder.get(String(p.order)) ?? []), p]);
  const re = q ? searchRegex(q) : undefined;
  const rows = orders.map((o) => {
    const own = byOrder.get(String(o._id)) ?? [];
    return {
      number: o.number,
      placedAt: o.createdAt.toISOString(),
      buyer: nameOf.get(String(o.user)) ?? "",
      packages: own.map((p) => ({ store: p.storeSnapshot?.name ?? "", status: p.status })),
      totalCents: o.totalCents,
      status: orderState(own.map((p) => p.status)),
    };
  });
  const found = re
    ? rows.filter((r) =>
        [r.number, r.buyer, ...r.packages.map((p) => p.store)].some((t) => re.test(t)),
      )
    : rows;
  const shown = status === "all" ? found : found.filter((r) => r.status === status);
  const body: z.infer<typeof listResponse> = {
    counts: Object.fromEntries([
      ["all", found.length],
      ...ORDER_STATES.map((s) => [s, found.filter((r) => r.status === s).length]),
    ]),
    orders: shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total: shown.length,
    page,
    pageSize: PAGE_SIZE,
  };
  res.json(body);
});

adminOrdersRouter.get("/orders/:number", validate({ params: numberParams }), async (req, res) => {
  const order = await Order.findOne({ number: req.params.number }).lean();
  if (!order) throw new HttpError(404, "not_found", "No such order");
  const pkgs = await Package.find({ order: order._id }).sort({ _id: 1 }).lean();
  const people = [
    order.user,
    ...pkgs.flatMap((p) => [...p.history.map((h) => h.by), ...(p.refunds ?? []).map((r) => r.by)]),
  ].filter((id): id is Types.ObjectId => !!id);
  const [users, labels, orders, store] = await Promise.all([
    User.find({ _id: { $in: people } }, { name: 1, email: 1 }).lean(),
    packageLabels(pkgs),
    Order.countDocuments({ user: order.user }),
    Store.findOne({ owner: order.user }, { name: 1 }).lean(),
  ]);
  const nameOf = (id?: Types.ObjectId | null) =>
    id ? users.find((u) => u._id.equals(id))?.name : undefined;
  const buyer = users.find((u) => u._id.equals(order.user));
  type Activity = z.infer<typeof orderResponse>["activity"][number];
  const placed: Activity = {
    kind: "placed",
    amountCents: order.totalCents,
    by: buyer?.name,
    at: order.createdAt.toISOString(),
  };
  const activity: Activity[] = [
    placed,
    ...pkgs.flatMap((p, i) => [
      // The first entry is the payment, already told by "placed".
      ...p.history.slice(1).map((h): Activity => ({
        kind: "status",
        package: i + 1,
        status: h.status ?? undefined,
        by: nameOf(h.by),
        at: (h.at ?? p.createdAt).toISOString(),
      })),
      // Packages saved before refunds existed have no list
      ...(p.refunds ?? []).map((r): Activity => ({
        kind: "refund",
        package: i + 1,
        amountCents: r.amountCents,
        reason: r.reason,
        by: nameOf(r.by),
        at: r.at.toISOString(),
      })),
    ]),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const address = order.address
    ? Object.fromEntries(Object.entries(order.address).filter(([, v]) => v != null))
    : undefined;
  const body: z.infer<typeof orderResponse> = {
    number: order.number,
    placedAt: order.createdAt.toISOString(),
    buyer: {
      name: buyer?.name ?? "",
      email: buyer?.email ?? undefined,
      orders,
      store: store?.name,
    },
    address: address as Record<string, string | number> | undefined,
    payment: {
      itemsTotalCents: order.itemsTotalCents,
      shippingCents: order.shippingCents,
      discount: order.discount
        ? { code: order.discount.code ?? "", cents: order.discount.cents }
        : undefined,
      totalCents: order.totalCents,
      walletCents: order.walletCents,
      cardCents: order.cardCents,
      refundedCents: pkgs.reduce((sum, p) => sum + refundedCents(p), 0),
    },
    packages: pkgs.map((p) => {
      const next = STEPS[STEPS.indexOf(p.status as (typeof STEPS)[number]) + 1];
      return {
        id: String(p._id),
        label: labels.get(String(p._id))!.label,
        store: { name: p.storeSnapshot?.name ?? "", slug: p.storeSnapshot?.slug ?? undefined },
        items: p.items.map((item) => ({
          title: item.title ?? "",
          image: item.image ?? undefined,
          options: item.options.map((o) => ({ label: o.label ?? "", value: o.value ?? "" })),
          condition: item.condition ?? undefined,
          grade: item.grade ?? undefined,
          priceCents: item.priceCents,
          quantity: item.quantity,
        })),
        itemsTotalCents: p.itemsTotalCents,
        shippingCents: p.shippingCents,
        discountShareCents: p.discountShareCents,
        status: p.status,
        steps: p.history.map((h) => ({
          status: h.status!,
          at: (h.at ?? p.createdAt).toISOString(),
        })),
        next: next === "paid" ? undefined : next,
        cancellable: p.status === "paid" || p.status === "checking",
        refundedCents: refundedCents(p),
        refundableCents: refundable(p),
      };
    }),
    activity,
  };
  res.json(body);
});

adminOrdersRouter.post(
  "/packages/:id/step",
  validate({ params: idParams, body: stepBody }),
  async (req, res) => {
    const id = req.params.id as string;
    const { to } = req.body as z.infer<typeof stepBody>;
    const pkg = await Package.findById(id, { status: 1 }).lean();
    if (!pkg) throw noPackage();
    const from = STEPS[STEPS.indexOf(to) - 1]!;
    // Tells the buyer, like auto-processing does, which may have moved it a moment ago.
    if (pkg.status !== from || !(await ITEMS.package.move(id, from, to, req.user!._id))) {
      throw new HttpError(409, "not_allowed", `A ${pkg.status} package cannot move to ${to}`);
    }
    await startProcessing("package", id, to);
    res.json({ status: to });
  },
);

adminOrdersRouter.post("/packages/:id/cancel", validate({ params: idParams }), async (req, res) => {
  const id = req.params.id as string;
  const pkg = await Package.findById(id, { user: 1 }).lean();
  if (!pkg) throw noPackage();
  const body = await cancelPackage(id, pkg.user, req.user!._id);
  await notify(pkg.user, "package_cancelled", { ...(await packageData(id)), ...body });
  res.json(body);
});

adminOrdersRouter.post(
  "/packages/:id/refund",
  validate({ params: idParams, body: refundBody }),
  async (req, res) => {
    const id = req.params.id as string;
    const { amountCents, reason } = req.body as z.infer<typeof refundBody>;
    await mongoose.connection.transaction(async (session) => {
      const pkg = await Package.findById(id).session(session);
      if (!pkg) throw noPackage();
      if (ENDED.includes(pkg.status)) {
        throw new HttpError(
          409,
          "not_refundable",
          "A cancelled or returned package was paid back already",
        );
      }
      if (amountCents > refundable(pkg)) {
        throw new HttpError(400, "invalid_input", "Some fields are not valid", {
          amountCents: "More than is left to refund on this package",
        });
      }
      const ref = { kind: "package" as const, id };
      // The seller's earning pays it: from pending until the return window has released it.
      const seller =
        pkg.storeSnapshot?.isPlatform || !(await Store.exists({ _id: pkg.store }).session(session))
          ? ({ kind: "platform" } as const)
          : ({ kind: "seller", owner: pkg.store } as const);
      const postings: Posting[] = [
        { wallet: { kind: "user", owner: pkg.user }, type: "refund", amountCents, ref },
        {
          wallet: seller,
          type: "refund",
          amountCents: -amountCents,
          ref,
          ...(seller.kind === "seller" && {
            bucket: pkg.earningReleasedAt ? "available" : "pending",
          }),
        },
      ];
      await post(postings, session);
      pkg.refunds.push({ amountCents, reason, at: new Date(), by: req.user!._id });
      await pkg.save({ session });
    });
    res.json({ amountCents });
  },
);

const packageErrors = { ...adminErrors, "404": errorResponse("No such package") };

export const adminOrdersPaths: ZodOpenApiPathsObject = {
  "/api/admin/orders": {
    get: {
      summary: "Every order, newest first, with search, status counts and each package's status",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "One page of orders", content: json(listResponse) },
        "400": errorResponse("Invalid query"),
        ...adminErrors,
      },
    },
  },
  "/api/admin/orders/{number}": {
    get: {
      summary: "One order: buyer, payment, packages with their steps and actions, and its activity",
      requestParams: { path: numberParams },
      responses: {
        "200": { description: "The order", content: json(orderResponse) },
        ...adminErrors,
        "404": errorResponse("No such order"),
      },
    },
  },
  "/api/admin/packages/{id}/step": {
    post: {
      summary: "Move a package to its next step by hand and tell the buyer",
      description:
        "Works with auto-processing on or off; while on, the next step is then scheduled.",
      requestParams: { path: idParams },
      requestBody: { content: json(stepBody) },
      responses: {
        "200": { description: "Moved", content: json(z.object({ status: stepBody.shape.to })) },
        "400": errorResponse("Invalid input"),
        ...packageErrors,
        "409": errorResponse("Not the package's next step (not_allowed)"),
      },
    },
  },
  "/api/admin/packages/{id}/cancel": {
    post: {
      summary: "Cancel a Paid or Checking package for the buyer: they get what they paid for it",
      requestParams: { path: idParams },
      responses: {
        "200": {
          description: "Cancelled",
          content: json(z.object({ refundCents: z.int() })),
        },
        ...packageErrors,
        "409": errorResponse("Already sending, delivered or cancelled (not_cancellable)"),
      },
    },
  },
  "/api/admin/packages/{id}/refund": {
    post: {
      summary: "Refund part or all of a package to the buyer's wallet, from the seller's earning",
      requestParams: { path: idParams },
      requestBody: { content: json(refundBody) },
      responses: {
        "200": { description: "Refunded", content: json(z.object({ amountCents: z.int() })) },
        "400": errorResponse("More than is left to refund"),
        ...packageErrors,
        "409": errorResponse(
          "Cancelled or returned (not_refundable), or the seller's wallet holds too little (insufficient_funds)",
        ),
      },
    },
  },
};
