import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { ADDRESS_LABELS } from "../addresses/address.model.js";
import { json } from "../auth/auth.routes.js";
import { CONDITIONS, GRADES } from "../stores/offer.model.js";
import {
  Order,
  Package,
  PACKAGE_STATUSES,
  RETURN_REASONS,
  RETURN_STATUSES,
  type PackageStatus,
} from "./order.model.js";

export const ORDER_STATUSES = [
  "paid",
  "checking",
  "sending",
  "partly_delivered",
  "delivered",
  "cancelled",
  "return_requested",
  "returned",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * The order's status, from its packages: cancelled ones are left out; an open return request
 * shows first; once any is delivered it is partly or fully delivered; before that, it is at the
 * stage of its slowest package.
 */
export function orderStatus(statuses: PackageStatus[]): OrderStatus {
  const live = statuses.filter((s) => s !== "cancelled");
  if (live.length === 0) return "cancelled";
  if (live.includes("return_requested")) return "return_requested";
  if (live.every((s) => s === "returned")) return "returned";
  const done = live.filter((s) => s === "delivered" || s === "returned").length;
  if (done === live.length) return "delivered";
  if (done > 0) return "partly_delivered";
  return (["paid", "checking", "sending"] as const).find((s) => live.includes(s))!;
}

const orderView = z
  .object({
    number: z.string(),
    invoiceNumber: z.string().meta({ example: "INV-10482" }),
    status: z.enum(ORDER_STATUSES),
    createdAt: z.iso.datetime(),
    address: z.object({
      label: z.enum(ADDRESS_LABELS).optional(),
      fullName: z.string().optional(),
      phone: z.string().optional(),
      street: z.string().optional(),
      building: z.string().optional(),
      city: z.string().optional(),
      country: z.string().optional(),
    }),
    discount: z.object({ code: z.string(), cents: z.int() }).optional(),
    itemsTotalCents: z.int(),
    shippingCents: z.int(),
    totalCents: z.int(),
    walletCents: z.int(),
    cardCents: z.int(),
    paymentIntentId: z
      .string()
      .optional()
      .meta({ description: "Paid partly by card: finds the order the card placed" }),
    packages: z.array(
      z.object({
        id: z.string(),
        store: z.object({
          name: z.string(),
          slug: z.string(),
          logo: z.string().optional(),
          isPlatform: z.boolean(),
        }),
        status: z.enum(PACKAGE_STATUSES),
        history: z.array(z.object({ status: z.enum(PACKAGE_STATUSES), at: z.iso.datetime() })),
        items: z.array(
          z.object({
            offer: z
              .string()
              .meta({ description: "The offer bought: with the package, the order line" }),
            productSlug: z.string().optional(),
            title: z.string().optional(),
            image: z.string().optional(),
            options: z.array(z.object({ label: z.string(), value: z.string() })),
            condition: z.enum(CONDITIONS).optional(),
            grade: z.enum(GRADES).optional(),
            priceCents: z.int(),
            quantity: z.int(),
          }),
        ),
        itemsTotalCents: z.int(),
        shippingCents: z.int(),
        discountShareCents: z.int(),
        totalCents: z.int().meta({ description: "Items + shipping − the discount share" }),
        deliveredAt: z.iso.datetime().optional(),
        returnRequest: z
          .object({
            reason: z.enum(RETURN_REASONS),
            details: z.string().optional(),
            photos: z.array(z.string()),
            at: z.iso.datetime(),
            status: z.enum(RETURN_STATUSES),
            rejectReason: z.string().optional(),
          })
          .optional(),
      }),
    ),
  })
  .meta({ id: "Order" });
type OrderView = z.infer<typeof orderView>;

type OrderDoc = InstanceType<typeof Order>;
type PackageDoc = InstanceType<typeof Package>;

function view(order: OrderDoc, packages: PackageDoc[]): OrderView {
  const a = order.address ?? {};
  return {
    number: order.number,
    invoiceNumber: order.number.replace(/^SA-/, "INV-"),
    status: orderStatus(packages.map((p) => p.status)),
    createdAt: order.createdAt.toISOString(),
    address: {
      label: a.label ?? undefined,
      fullName: a.fullName ?? undefined,
      phone: a.phone ?? undefined,
      street: a.street ?? undefined,
      building: a.building ?? undefined,
      city: a.city ?? undefined,
      country: a.country ?? undefined,
    },
    ...(order.discount?.code && {
      discount: { code: order.discount.code, cents: order.discount.cents },
    }),
    itemsTotalCents: order.itemsTotalCents,
    shippingCents: order.shippingCents,
    totalCents: order.totalCents,
    walletCents: order.walletCents,
    cardCents: order.cardCents,
    paymentIntentId: order.paymentIntentId ?? undefined,
    packages: packages.map((p) => ({
      id: String(p._id),
      store: {
        name: p.storeSnapshot?.name ?? "",
        slug: p.storeSnapshot?.slug ?? "",
        logo: p.storeSnapshot?.logo ?? undefined,
        isPlatform: p.storeSnapshot?.isPlatform ?? false,
      },
      status: p.status,
      history: p.history.map((h) => ({ status: h.status!, at: h.at!.toISOString() })),
      items: p.items.map((i) => ({
        offer: String(i.offer),
        productSlug: i.productSlug ?? undefined,
        title: i.title ?? undefined,
        image: i.image ?? undefined,
        options: i.options.map((o) => ({ label: o.label ?? "", value: o.value ?? "" })),
        condition: i.condition ?? undefined,
        grade: i.grade ?? undefined,
        priceCents: i.priceCents,
        quantity: i.quantity,
      })),
      itemsTotalCents: p.itemsTotalCents,
      shippingCents: p.shippingCents,
      discountShareCents: p.discountShareCents,
      totalCents: p.itemsTotalCents + p.shippingCents - p.discountShareCents,
      deliveredAt: p.deliveredAt?.toISOString(),
      returnRequest: p.returnRequest
        ? {
            reason: p.returnRequest.reason,
            details: p.returnRequest.details ?? undefined,
            photos: p.returnRequest.photos,
            at: p.returnRequest.at.toISOString(),
            status: p.returnRequest.status ?? "pending",
            rejectReason: p.returnRequest.rejectReason ?? undefined,
          }
        : undefined,
    })),
  };
}

const listQuery = z.object({ status: z.enum(ORDER_STATUSES).optional() });
const numberParams = z.object({ number: z.string().regex(/^SA-\d+$/, "Not an order number") });

export const ordersRouter = Router();
ordersRouter.use(requireAuth);

ordersRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { status } = req.query as z.infer<typeof listQuery>;
  // shortcut: loads all the buyer's orders, since the status is worked out, not stored; page or
  // store the status when a buyer has hundreds.
  const orders = await Order.find({ user: req.user!._id }).sort({ createdAt: -1 });
  const packages = await Package.find({ order: { $in: orders.map((o) => o._id) } }).sort({
    _id: 1,
  });
  const views = orders.map((o) =>
    view(
      o,
      packages.filter((p) => p.order.equals(o._id)),
    ),
  );
  res.json({ orders: status ? views.filter((v) => v.status === status) : views });
});

ordersRouter.get("/:number", validate({ params: numberParams }), async (req, res) => {
  const order = await Order.findOne({ number: req.params.number, user: req.user!._id });
  if (!order) throw new HttpError(404, "not_found", "No such order");
  res.json(view(order, await Package.find({ order: order._id }).sort({ _id: 1 })));
});

const signIn = errorResponse("Not signed in");

export const ordersPaths: ZodOpenApiPathsObject = {
  "/api/orders": {
    get: {
      summary: "The buyer's orders, newest first, with their packages",
      requestParams: { query: listQuery },
      responses: {
        "200": {
          description: "The orders",
          content: json(z.object({ orders: z.array(orderView) })),
        },
        "400": errorResponse("Invalid input"),
        "401": signIn,
      },
    },
  },
  "/api/orders/{number}": {
    get: {
      summary: "One order: packages, each package's history, and the invoice data",
      requestParams: { path: numberParams },
      responses: {
        "200": { description: "The order", content: json(orderView) },
        "400": errorResponse("Invalid input"),
        "401": signIn,
        "404": errorResponse("Not the buyer's order (not_found)"),
      },
    },
  },
};
