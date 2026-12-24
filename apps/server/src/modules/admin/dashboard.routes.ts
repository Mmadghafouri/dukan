import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { usageToday } from "../../lib/usage.js";
import { json } from "../auth/auth.routes.js";
import { Product } from "../catalog/product.model.js";
import { Order, Package, PACKAGE_STATUSES } from "../orders/order.model.js";
import { AdminRequest } from "../requests/admin-request.model.js";
import { CategoryRequest } from "../requests/category-request.model.js";
import { SellerRequest } from "../requests/seller-request.model.js";
import { periods, SOLD } from "../seller/seller.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { Withdrawal } from "../wallets/withdrawals.js";
import { adminErrors, requireAdmin } from "./admin.js";

const waiting = (description: string) =>
  z.object({ n: z.int(), cents: z.int().optional() }).meta({ description });

const dashboardResponse = z.object({
  last30: z.object({
    salesCents: z.int().meta({ description: "Item totals of every seller, before commission" }),
    commissionCents: z.int(),
    newUsers: z.int(),
    newSellers: z.int().meta({ description: "Stores opened" }),
  }),
  orders: z.int().meta({ description: "Every order ever placed" }),
  packages: z.record(z.enum(PACKAGE_STATUSES), z.int()).meta({ description: "Count by status" }),
  waiting: z.object({
    pendingProducts: z.object({
      n: z.int(),
      duplicates: z.int().meta({ description: "Those with a likely duplicate" }),
    }),
    sellerRequests: waiting("Become-seller requests"),
    adminRequests: waiting("Become-admin requests"),
    categoryRequests: waiting("New-category requests, which always wait for a person"),
    returns: waiting("Open returns, with what they will refund"),
    withdrawals: waiting("Pending withdrawals, with what they will pay out"),
  }),
  days: z.array(z.object({ date: z.iso.date(), salesCents: z.int() })).meta({
    description: "The last 30 days, oldest first, today included; days without sales are 0",
  }),
  usage: z
    .array(
      z.object({
        key: z.string(),
        name: z.string(),
        used: z.number().meta({ description: "A count, characters or bytes" }),
        limit: z.number(),
        period: z.enum(["day", "month", "total"]),
        percent: z.int(),
      }),
    )
    .meta({ description: "The app's own count for each free tier: today, this month or in all" }),
});

export const adminDashboardRouter = Router();

adminDashboardRouter.get("/", ...requireAdmin, async (_req, res) => {
  const { days } = periods();
  const since = { $gte: days };
  const [byDay, byStatus, orders, newUsers, newSellers, products, dupes, requests] =
    await Promise.all([
      Package.aggregate<{ _id: string; cents: number; commission: number }>([
        { $match: { status: SOLD, createdAt: since } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            cents: { $sum: "$itemsTotalCents" },
            commission: { $sum: "$commissionCents" },
          },
        },
      ]),
      Package.aggregate<{ _id: (typeof PACKAGE_STATUSES)[number]; n: number }>([
        { $group: { _id: "$status", n: { $sum: 1 } } },
      ]),
      Order.estimatedDocumentCount(),
      User.countDocuments({ createdAt: since }),
      Store.countDocuments({ isPlatform: false, createdAt: since }),
      Product.countDocuments({ status: "pending" }),
      Product.countDocuments({ status: "pending", "duplicates.0": { $exists: true } }),
      Promise.all([
        SellerRequest.countDocuments({ status: "pending" }),
        AdminRequest.countDocuments({ status: "pending" }),
        CategoryRequest.countDocuments({ status: "pending" }),
      ]),
    ]);
  const [returns, withdrawals, usage] = await Promise.all([
    Package.aggregate<{ n: number; cents: number }>([
      { $match: { "returnRequest.status": { $in: ["pending", "approved"] } } },
      {
        $group: {
          _id: null,
          n: { $sum: 1 },
          cents: {
            $sum: {
              $subtract: [{ $add: ["$itemsTotalCents", "$shippingCents"] }, "$discountShareCents"],
            },
          },
        },
      },
    ]),
    Withdrawal.aggregate<{ n: number; cents: number }>([
      { $match: { status: "pending" } },
      { $group: { _id: null, n: { $sum: 1 }, cents: { $sum: "$amountCents" } } },
    ]),
    usageToday(),
  ]);
  const day = new Map(byDay.map((d) => [d._id, d]));
  const [sellerRequests, adminRequests, categoryRequests] = requests;
  const body: z.infer<typeof dashboardResponse> = {
    last30: {
      salesCents: byDay.reduce((sum, d) => sum + d.cents, 0),
      commissionCents: byDay.reduce((sum, d) => sum + d.commission, 0),
      newUsers,
      newSellers,
    },
    orders,
    packages: Object.fromEntries(
      PACKAGE_STATUSES.map((s) => [s, byStatus.find((b) => b._id === s)?.n ?? 0]),
    ) as Record<(typeof PACKAGE_STATUSES)[number], number>,
    waiting: {
      pendingProducts: { n: products, duplicates: dupes },
      sellerRequests: { n: sellerRequests },
      adminRequests: { n: adminRequests },
      categoryRequests: { n: categoryRequests },
      returns: { n: returns[0]?.n ?? 0, cents: returns[0]?.cents ?? 0 },
      withdrawals: { n: withdrawals[0]?.n ?? 0, cents: withdrawals[0]?.cents ?? 0 },
    },
    days: Array.from({ length: 30 }, (_, i) => {
      const date = new Date(days.getTime() + i * 86_400_000).toISOString().slice(0, 10);
      return { date, salesCents: day.get(date)?.cents ?? 0 };
    }),
    usage,
  };
  res.json(body);
});

export const adminDashboardPaths: ZodOpenApiPathsObject = {
  "/api/admin/dashboard": {
    get: {
      summary:
        "The admin dashboard: 30 days of sales and commission, new users and sellers, packages by status, what waits, free-tier usage",
      responses: {
        "200": { description: "The figures", content: json(dashboardResponse) },
        ...adminErrors,
      },
    },
  },
};
