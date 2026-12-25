import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { getPayment } from "../../lib/mockgateway.js";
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

export const paymentsRouter = Router();
paymentsRouter.use(requireAuth);

/**
 * The buyer is back from MockGateway's page: ask MockGateway how the payment ended and act on
 * it once (repeats change nothing). Paid: place the order or credit the deposit. Not paid: put
 * the held stock back now instead of after 15 minutes.
 */
paymentsRouter.post("/confirm", validate({ body: confirmBody }), async (req, res) => {
  const { paymentIntentId } = req.body as z.infer<typeof confirmBody>;
  const payment = await getPayment(paymentIntentId);
  if (!payment || payment.metadata.userId !== String(req.user!._id)) {
    throw new HttpError(404, "not_found", "No such payment");
  }
  const purpose = payment.metadata.purpose === "deposit" ? "deposit" : "order";
  const amountCents = payment.amount;
  let body: z.infer<typeof confirmResponse>;
  if (payment.status === "succeeded") {
    if (purpose === "deposit") {
      await creditDeposit(payment);
      body = { status: "succeeded", purpose, amountCents };
    } else {
      await placeCardOrder(payment);
      const order = await Order.findOne({ paymentIntentId }, { number: 1 }).lean();
      body = order
        ? { status: "succeeded", purpose, amountCents, orderNumber: order.number }
        : { status: "refunded", purpose, amountCents };
    }
  } else if (FAILED.includes(payment.status)) {
    // shortcut: a payment left unpaid now and paid later on the same page is only placed if the
    // buyer comes back again; add MockGateway's webhook if that matters.
    if (purpose === "order") await release(paymentIntentId);
    body = { status: "failed", purpose, amountCents };
  } else {
    body = { status: "pending", purpose, amountCents };
  }
  res.json(body);
});

export const paymentsPaths: ZodOpenApiPathsObject = {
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
