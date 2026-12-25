import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { getPayment, type GatewayPayment } from "../../lib/mockgateway.js";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { release } from "../checkout/reservation.js";
import { Order } from "../orders/order.model.js";
import { placeCardOrder } from "../orders/place.js";
import { creditDeposit } from "../wallets/deposits.js";

const confirmBody = z.object({
  paymentIntentId: z.string().regex(/^pi_\w+$/, "Not a payment id"),
});
const confirmResponse = z
  .object({
    status: z.enum(["succeeded", "failed", "pending", "refunded"]).meta({
      description:
        "refunded: paid, but the order could no longer be placed, so the money went to the wallet",
    }),
    purpose: z.enum(["order", "deposit"]),
    amountCents: z.int().meta({ description: "The card payment, in cents" }),
    orderNumber: z.string().optional(),
  })
  .meta({ id: "PaymentConfirmation" });

// MockGateway's final "not paid" states; the others (processing, requires_action) may still pay.
const FAILED = ["requires_payment_method", "canceled"];

/**
 * Acts on a payment as MockGateway reports it, once (repeats change nothing). Paid: place the
 * order or credit the deposit. Not paid: put the held stock back now instead of after 15 minutes.
 */
async function settle(payment: GatewayPayment): Promise<z.infer<typeof confirmResponse>> {
  const purpose = payment.metadata.purpose === "deposit" ? "deposit" : "order";
  const amountCents = payment.amount;
  if (payment.status === "succeeded") {
    if (purpose === "deposit") {
      await creditDeposit(payment);
      return { status: "succeeded", purpose, amountCents };
    }
    await placeCardOrder(payment);
    const order = await Order.findOne({ paymentIntentId: payment.id }, { number: 1 }).lean();
    return order
      ? { status: "succeeded", purpose, amountCents, orderNumber: order.number }
      : { status: "refunded", purpose, amountCents };
  }
  if (FAILED.includes(payment.status)) {
    // A released hold is taken again if this payment still succeeds later (claimHold).
    if (purpose === "order") await release(payment.id);
    return { status: "failed", purpose, amountCents };
  }
  return { status: "pending", purpose, amountCents };
}

/**
 * The payment id in a webhook body: a Stripe-style `pi_…` anywhere in it, else a `payment_id`
 * (the /pg/pay/ id). MockGateway's docs don't give the body's shape, so it is searched.
 */
export function webhookPaymentId(body: unknown, depth = 0): string | undefined {
  if (depth > 5 || !body || typeof body !== "object") return undefined;
  const entries = Object.entries(body as Record<string, unknown>);
  for (const [, v] of entries) if (typeof v === "string" && /^pi_\w+$/.test(v)) return v;
  for (const [, v] of entries) {
    const found = webhookPaymentId(v, depth + 1);
    if (found) return found;
  }
  const id = (body as Record<string, unknown>).payment_id;
  return depth === 0 && typeof id === "string" && /^[\w-]{8,64}$/.test(id) ? id : undefined;
}

export const paymentsRouter = Router();

/**
 * MockGateway's webhook, for a buyer who paid but never came back. Nothing in the body is
 * trusted: the payment is looked up on MockGateway with our key, so a forged call changes nothing.
 */
paymentsRouter.post("/webhook", async (req, res) => {
  const id = webhookPaymentId(req.body);
  const payment = id ? await getPayment(id) : null;
  if (payment) await settle(payment);
  res.json({ received: true });
});

paymentsRouter.use(requireAuth);

/** The buyer is back from MockGateway's page: settle the payment and say how it ended. */
paymentsRouter.post("/confirm", validate({ body: confirmBody }), async (req, res) => {
  const { paymentIntentId } = req.body as z.infer<typeof confirmBody>;
  const payment = await getPayment(paymentIntentId);
  if (!payment || payment.metadata.userId !== String(req.user!._id)) {
    throw new HttpError(404, "not_found", "No such payment");
  }
  res.json(await settle(payment));
});

export const paymentsPaths: ZodOpenApiPathsObject = {
  "/api/payments/webhook": {
    post: {
      summary: "MockGateway's webhook; not for the client",
      description:
        "Takes the payment id from the body, looks the payment up on MockGateway and settles it like the confirm route, once. Always answers 200.",
      requestBody: { content: { "application/json": { schema: z.object({}).loose() } } },
      responses: {
        "200": {
          description: "Received",
          content: { "application/json": { schema: z.object({ received: z.boolean() }) } },
        },
      },
    },
  },
  "/api/payments/confirm": {
    post: {
      summary: "Finish a card payment when the buyer returns from MockGateway",
      description:
        "Looks the payment up on MockGateway. Succeeded: places the order (or credits the deposit) once. Declined or canceled: releases the held stock at once.",
      requestBody: { content: json(confirmBody) },
      responses: {
        "200": { description: "How the payment ended", content: json(confirmResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "404": errorResponse("Not the buyer's payment (not_found)"),
        "503": errorResponse("Card payments are not set up (payments_off)"),
      },
    },
  },
};
