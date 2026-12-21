import express, { Router } from "express";
import type Stripe from "stripe";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { env } from "../../lib/env.js";
import { errorResponse } from "../../lib/openapi.js";
import { requireStripe } from "../../lib/stripe.js";
import { HttpError } from "../../middleware/errors.js";
import { release } from "../checkout/reservation.js";
import { placeCardOrder } from "../orders/place.js";
import { creditDeposit } from "../wallets/deposits.js";

/** Stripe's events. Mounted before express.json(): the signature is over the raw body. */
export const stripeWebhookRouter = Router();

stripeWebhookRouter.post("/", express.raw({ type: "application/json" }), async (req, res) => {
  const signature = req.get("stripe-signature");
  let event: Stripe.Event;
  try {
    event = requireStripe().webhooks.constructEvent(
      req.body as Buffer,
      signature ?? "",
      env.STRIPE_WEBHOOK_SECRET ?? "",
    );
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, "bad_signature", "The Stripe signature does not match");
  }

  if (event.type === "payment_intent.succeeded") {
    const intent = event.data.object;
    if (intent.metadata.purpose === "deposit") await creditDeposit(intent);
    else if (intent.metadata.purpose === "order") await placeCardOrder(intent);
  } else if (event.type === "payment_intent.payment_failed") {
    // A failed card puts back the stock held for it.
    await release(event.data.object.id);
  }
  res.json({ received: true });
});

export const stripeWebhookPaths: ZodOpenApiPathsObject = {
  "/api/stripe/webhook": {
    post: {
      summary: "Stripe's events (signed); not for the client",
      description:
        "payment_intent.succeeded credits a deposit or places a card order, once; payment_intent.payment_failed releases the stock held for the payment.",
      requestParams: { header: z.object({ "stripe-signature": z.string() }) },
      requestBody: { content: { "application/json": { schema: z.object({}).loose() } } },
      responses: {
        "200": {
          description: "Received",
          content: { "application/json": { schema: z.object({ received: z.boolean() }) } },
        },
        "400": errorResponse("The signature does not match (bad_signature)"),
        "503": errorResponse("Stripe is not set up (payments_off)"),
      },
    },
  },
};
