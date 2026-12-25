import { HttpError } from "../middleware/errors.js";
import { env } from "./env.js";

/** A payment as MockGateway's Stripe template returns it (Stripe's PaymentIntent shape). */
export type GatewayPayment = {
  id: string;
  status: string;
  amount: number;
  metadata: Record<string, string>;
  next_action?: { redirect_to_url?: { url: string } } | null;
};

const base = () => {
  if (!env.MOCKGATEWAY_SLUG || !env.MOCKGATEWAY_API_KEY) {
    throw new HttpError(503, "payments_off", "Card payments are not set up");
  }
  return `https://mockgateway.com/api/base/${env.MOCKGATEWAY_SLUG}/v1/payment_intents`;
};

async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.MOCKGATEWAY_API_KEY}`,
      "Content-Type": "application/json",
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`MockGateway answered ${res.status}: ${await res.text()}`);
  return (await res.json()) as GatewayPayment;
}

/**
 * Starts a card payment in US cents. The buyer pays on `url` (MockGateway's page) and comes back
 * to `returnUrl` with `?payment_intent=<id>`.
 */
export async function createPayment(
  amountCents: number,
  metadata: Record<string, string>,
  returnUrl: string,
) {
  const payment = await call(base(), {
    method: "POST",
    body: JSON.stringify({
      amount: amountCents,
      currency: "usd",
      metadata,
      return_url: returnUrl,
    }),
  });
  // 404 here means MockGateway has no such gateway: MOCKGATEWAY_SLUG is wrong
  if (!payment) throw new Error(`MockGateway has no gateway "${env.MOCKGATEWAY_SLUG}"`);
  const url = payment.next_action?.redirect_to_url?.url;
  if (!url) throw new Error("MockGateway sent no payment page");
  return { id: payment.id, url };
}

/** The payment as MockGateway has it now, or null if there is no such payment. */
export const getPayment = async (id: string) => call(`${base()}/${encodeURIComponent(id)}`);
