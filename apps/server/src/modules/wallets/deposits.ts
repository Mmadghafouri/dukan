import { Types } from "mongoose";
import type Stripe from "stripe";
import { post } from "./ledger.js";

/**
 * Credits a succeeded deposit PaymentIntent to its user's wallet. A repeat of the same payment
 * (Stripe retries webhooks) hits the one-deposit-per-payment index and changes nothing.
 */
export async function creditDeposit(intent: Stripe.PaymentIntent) {
  try {
    await post([
      {
        wallet: { kind: "user", owner: new Types.ObjectId(intent.metadata.userId) },
        type: "deposit",
        amountCents: intent.amount_received,
        ref: { kind: "payment", id: intent.id },
      },
    ]);
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
  }
}
