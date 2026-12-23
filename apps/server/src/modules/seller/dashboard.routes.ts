import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { json } from "../auth/auth.routes.js";
import { Package } from "../orders/order.model.js";
import { Wallet } from "../wallets/wallet.model.js";
import { monthSales, periods, requireStore, SOLD, storeErrors, storeOf } from "./seller.js";

const dashboardResponse = z.object({
  month: z.object({
    salesCents: z.int().meta({ description: "Item totals this month (UTC), before commission" }),
    commissionCents: z.int().meta({ description: "The commission on those sales" }),
  }),
  toHandle: z.object({ paid: z.int(), checking: z.int() }),
  wallet: z.object({ availableCents: z.int(), pendingCents: z.int() }),
  days: z.array(z.object({ date: z.iso.date(), salesCents: z.int() })).meta({
    description: "The last 30 days, oldest first, today included; days without sales are 0",
  }),
});

export const sellerDashboardRouter = Router();

sellerDashboardRouter.get("/", ...requireStore, async (_req, res) => {
  const store = storeOf(res);
  const { days } = periods();
  const [monthly, byDay, handle, wallet] = await Promise.all([
    monthSales(store._id),
    Package.aggregate<{ _id: string; cents: number }>([
      { $match: { store: store._id, status: SOLD, createdAt: { $gte: days } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          cents: { $sum: "$itemsTotalCents" },
        },
      },
    ]),
    Package.aggregate<{ _id: "paid" | "checking"; n: number }>([
      { $match: { store: store._id, status: { $in: ["paid", "checking"] } } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    Wallet.findOne({ kind: "seller", owner: store._id }).lean(),
  ]);
  const salesOn = new Map(byDay.map((d) => [d._id, d.cents]));
  const body: z.infer<typeof dashboardResponse> = {
    month: monthly,
    toHandle: {
      paid: handle.find((h) => h._id === "paid")?.n ?? 0,
      checking: handle.find((h) => h._id === "checking")?.n ?? 0,
    },
    wallet: {
      availableCents: wallet?.availableCents ?? 0,
      pendingCents: wallet?.pendingCents ?? 0,
    },
    days: Array.from({ length: 30 }, (_, i) => {
      const date = new Date(days.getTime() + i * 86_400_000).toISOString().slice(0, 10);
      return { date, salesCents: salesOn.get(date) ?? 0 };
    }),
  };
  res.json(body);
});

export const sellerDashboardPaths: ZodOpenApiPathsObject = {
  "/api/seller/dashboard": {
    get: {
      summary:
        "The seller's dashboard: sales and commission this month, packages to handle, wallet, 30 days of sales",
      responses: {
        "200": { description: "The figures", content: json(dashboardResponse) },
        ...storeErrors,
      },
    },
  },
};
