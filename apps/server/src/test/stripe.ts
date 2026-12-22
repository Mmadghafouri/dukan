import type { Express } from "express";
import request from "supertest";
import { env } from "../lib/env.js";
import { stripe } from "../lib/stripe.js";

/** Sends a Stripe event to the webhook, signed with the test webhook secret. */
export function sendStripeEvent(app: Express, type: string, object: object) {
  const payload = JSON.stringify({
    id: `evt_${Math.random()}`,
    object: "event",
    type,
    data: { object },
  });
  const signature = stripe!.webhooks.generateTestHeaderString({
    payload,
    secret: env.STRIPE_WEBHOOK_SECRET!,
  });
  return request(app)
    .post("/api/stripe/webhook")
    .set("Content-Type", "application/json")
    .set("Stripe-Signature", signature)
    .send(payload);
}
