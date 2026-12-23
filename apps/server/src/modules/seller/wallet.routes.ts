import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { startProcessing } from "../../jobs/advance.js";
import { errorResponse } from "../../lib/openapi.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Package } from "../orders/order.model.js";
import { earningCents } from "../orders/place.js";
import { Wallet } from "../wallets/wallet.model.js";
import {
  MIN_WITHDRAWAL_CENTS,
  requestWithdrawal,
  Withdrawal,
  WITHDRAWAL_STATUSES,
} from "../wallets/withdrawals.js";
import { monthSales, packageLabels, requireStore, storeErrors, storeOf } from "./seller.js";

const SALES_SHOWN = 50;

const withdrawalView = z
  .object({
    id: z.string(),
    amountCents: z.int(),
    status: z.enum(WITHDRAWAL_STATUSES),
    rejectReason: z.string().optional(),
    createdAt: z.iso.datetime(),
    paidOutAt: z.iso.datetime().optional(),
  })
  .meta({ id: "Withdrawal" });

const walletResponse = z.object({
  availableCents: z.int(),
  pendingCents: z.int(),
  month: z.object({
    salesCents: z.int().meta({ description: "Item totals this month (UTC)" }),
    commissionCents: z.int(),
  }),
  paidOutThisYearCents: z.int(),
  sales: z
    .array(
      z.object({
        packageId: z.string(),
        label: z.string(),
        date: z.iso.datetime(),
        itemsTotalCents: z.int(),
        commissionPercent: z.number(),
        commissionCents: z.int(),
        shippingCents: z.int(),
        netCents: z.int().meta({ description: "Items − commission + shipping" }),
        state: z.enum(["pending", "available", "reversed"]),
        availableAt: z.iso.datetime().optional().meta({
          description: "When a pending earning becomes available; unset until delivery",
        }),
      }),
    )
    .meta({ description: "The latest 50 packages, newest first" }),
  withdrawals: z.array(withdrawalView).meta({ description: "Newest first" }),
});

const withdrawBody = z.object({
  amountCents: z
    .int()
    .min(MIN_WITHDRAWAL_CENTS, "At least $20")
    .meta({ description: "Up to the available balance" }),
});

const view = (w: InstanceType<typeof Withdrawal>): z.infer<typeof withdrawalView> => ({
  id: String(w._id),
  amountCents: w.amountCents,
  status: w.status,
  rejectReason: w.rejectReason ?? undefined,
  createdAt: w.createdAt.toISOString(),
  paidOutAt: w.history.find((h) => h.status === "paid_out")?.at?.toISOString(),
});

export const sellerWalletRouter = Router();

sellerWalletRouter.get("/", ...requireStore, async (_req, res) => {
  const store = storeOf(res)._id;
  const year = new Date(Date.UTC(new Date().getUTCFullYear(), 0));
  const [wallet, month, pkgs, withdrawals] = await Promise.all([
    Wallet.findOne({ kind: "seller", owner: store }).lean(),
    monthSales(store),
    Package.find({ store }).sort({ createdAt: -1, _id: -1 }).limit(SALES_SHOWN).lean(),
    Withdrawal.find({ store }).sort({ createdAt: -1 }),
  ]);
  const labels = await packageLabels(pkgs);
  const kept = (status: string) => status !== "cancelled" && status !== "returned";

  const body: z.infer<typeof walletResponse> = {
    availableCents: wallet?.availableCents ?? 0,
    pendingCents: wallet?.pendingCents ?? 0,
    month,
    paidOutThisYearCents: withdrawals
      .filter((w) => w.status === "paid_out" && w.createdAt >= year)
      .reduce((n, w) => n + w.amountCents, 0),
    sales: pkgs.map((p) => ({
      packageId: String(p._id),
      label: labels.get(String(p._id))!.label,
      date: p.createdAt.toISOString(),
      itemsTotalCents: p.itemsTotalCents,
      commissionPercent: p.commissionPercent,
      commissionCents: p.commissionCents,
      shippingCents: p.shippingCents,
      netCents: earningCents(p),
      state: !kept(p.status) ? "reversed" : p.earningReleasedAt ? "available" : "pending",
      availableAt: p.earningAvailableAt?.toISOString(),
    })),
    withdrawals: withdrawals.map(view),
  };
  res.json(body);
});

sellerWalletRouter.post(
  "/withdrawals",
  ...requireStore,
  validate({ body: withdrawBody }),
  async (req, res) => {
    const { amountCents } = req.body as z.infer<typeof withdrawBody>;
    const withdrawal = await requestWithdrawal(storeOf(res)._id, amountCents);
    await startProcessing("withdrawal", String(withdrawal._id), "pending");
    res.status(201).json(view(withdrawal));
  },
);

export const sellerWalletPaths: ZodOpenApiPathsObject = {
  "/api/seller/wallet": {
    get: {
      summary:
        "The seller wallet: balances, this month's sales and commission, per-sale breakdown and payouts",
      responses: {
        "200": { description: "The wallet", content: json(walletResponse) },
        ...storeErrors,
      },
    },
  },
  "/api/seller/wallet/withdrawals": {
    post: {
      summary:
        "Asks for a payout of $20 or more from the available balance; auto-processing pays it out",
      requestBody: { content: json(withdrawBody) },
      responses: {
        "201": { description: "The withdrawal, pending", content: json(withdrawalView) },
        "400": errorResponse("Under $20"),
        ...storeErrors,
        "409": errorResponse("More than the available balance (insufficient_funds)"),
      },
    },
  },
};
