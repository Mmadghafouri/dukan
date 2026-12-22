import Stripe from "stripe";
import { HttpError } from "../middleware/errors.js";
import { env } from "./env.js";

/** The Stripe client, or null when STRIPE_SECRET_KEY is not set. */
export const stripe = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;

/** The client, or a 503 for routes that need Stripe when it is not set up. */
export function requireStripe() {
  if (!stripe) throw new HttpError(503, "payments_off", "Card payments are not set up");
  return stripe;
}
