import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireStripe } from "../../lib/stripe.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Order, Package } from "../orders/order.model.js";
import { LEDGER_TYPES, LedgerEntry, REF_KINDS } from "./ledger.model.js";
import { Wallet } from "./wallet.model.js";

const HISTORY = 50;

const depositBody = z.object({
  amountCents: z
    .int()
    .min(500, "The smallest deposit is $5")
    .max(1_000_000, "The largest deposit is $10,000"),
});
const depositResponse = z.object({
  clientSecret: z.string().meta({ description: "For Stripe's Payment Element" }),
  paymentIntentId: z.string(),
});
const walletResponse = z
  .object({
    availableCents: z.int(),
    entries: z
      .array(
        z.object({
          id: z.string(),
          type: z.enum(LEDGER_TYPES),
          amountCents: z.int().meta({ description: "Signed: money in is positive" }),
          balanceAfterCents: z.int(),
          ref: z.object({ kind: z.enum(REF_KINDS), id: z.string() }),
          orderNumber: z
            .string()
            .optional()
            .meta({ description: "The order paid or refunded, for order and package refs" }),
          refundFor: z
            .enum(["cancel", "return"])
            .optional()
            .meta({ description: "Why a package was refunded" }),
          createdAt: z.iso.datetime(),
        }),
      )
      .meta({ description: `The latest ${HISTORY}, newest first` }),
    totals: z
      .object({
        depositedCents: z.int(),
        deposits: z.int(),
        spentCents: z.int().meta({ description: "Paid for orders from the wallet, positive" }),
        payments: z.int(),
        refundedCents: z.int(),
        refunds: z.int(),
      })
      .meta({ description: "Over the whole history" }),
  })
  .meta({ id: "Wallet" });

export const walletRouter = Router();
walletRouter.use(requireAuth);

walletRouter.get("/", async (req, res) => {
  const wallet = await Wallet.findOne({ kind: "user", owner: req.user!._id }).lean();
  const entries = wallet
    ? await LedgerEntry.find({ wallet: wallet._id }).sort({ _id: -1 }).limit(HISTORY).lean()
    : [];
  const sums = wallet
    ? await LedgerEntry.aggregate<{ _id: string; cents: number; count: number }>([
        { $match: { wallet: wallet._id, type: { $in: ["deposit", "order_payment", "refund"] } } },
        { $group: { _id: "$type", cents: { $sum: "$amountCents" }, count: { $sum: 1 } } },
      ])
    : [];
  const sum = (type: string) => sums.find((s) => s._id === type) ?? { cents: 0, count: 0 };

  // Refunds point at a package: show its order's number and whether it was a cancel or a return.
  const packageIds = entries.filter((e) => e.ref!.kind === "package").map((e) => e.ref!.id);
  const packages = await Package.find({ _id: { $in: packageIds } }, { order: 1, status: 1 }).lean();
  const orders = await Order.find(
    { _id: { $in: packages.map((p) => p.order) } },
    { number: 1 },
  ).lean();
  const ofPackage = (id: string) => {
    const pkg = packages.find((p) => String(p._id) === id);
    const order = pkg && orders.find((o) => String(o._id) === String(pkg.order));
    return {
      ...(order && { orderNumber: order.number }),
      ...(pkg && {
        refundFor: pkg.status === "cancelled" ? ("cancel" as const) : ("return" as const),
      }),
    };
  };

  const body: z.infer<typeof walletResponse> = {
    availableCents: wallet?.availableCents ?? 0,
    entries: entries.map((e) => ({
      id: String(e._id),
      type: e.type,
      amountCents: e.amountCents,
      balanceAfterCents: e.balanceAfterCents,
      ref: { kind: e.ref!.kind, id: e.ref!.id },
      ...(e.ref!.kind === "order" && { orderNumber: e.ref!.id }),
      ...(e.ref!.kind === "package" && ofPackage(e.ref!.id)),
      createdAt: e.createdAt.toISOString(),
    })),
    totals: {
      depositedCents: sum("deposit").cents,
      deposits: sum("deposit").count,
      spentCents: -sum("order_payment").cents,
      payments: sum("order_payment").count,
      refundedCents: sum("refund").cents,
      refunds: sum("refund").count,
    },
  };
  res.json(body);
});

walletRouter.post("/deposits", validate({ body: depositBody }), async (req, res) => {
  const { amountCents } = req.body as z.infer<typeof depositBody>;
  const intent = await requireStripe().paymentIntents.create({
    amount: amountCents,
    currency: "usd",
    // Cards only, as the inline Payment Element asks: no method that leaves the page.
    allowed_payment_method_types: ["card"],
    metadata: { purpose: "deposit", userId: String(req.user!._id) },
  });
  const body: z.infer<typeof depositResponse> = {
    clientSecret: intent.client_secret!,
    paymentIntentId: intent.id,
  };
  res.status(201).json(body);
});

const signIn = errorResponse("Not signed in");

export const walletPaths: ZodOpenApiPathsObject = {
  "/api/wallet": {
    get: {
      summary: "The buyer's wallet balance and history",
      responses: {
        "200": { description: "The wallet", content: json(walletResponse) },
        "401": signIn,
      },
    },
  },
  "/api/wallet/deposits": {
    post: {
      summary: "Start a deposit ($5 to $10,000) paid by card",
      description:
        "Returns a PaymentIntent client secret for Stripe's Payment Element. The wallet is credited when Stripe's payment_intent.succeeded webhook arrives.",
      requestBody: { content: json(depositBody) },
      responses: {
        "201": { description: "The payment to confirm", content: json(depositResponse) },
        "400": errorResponse("Invalid input"),
        "401": signIn,
        "503": errorResponse("Stripe is not set up (payments_off)"),
      },
    },
  },
};
