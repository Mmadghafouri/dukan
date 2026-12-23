import { dollarsToCents } from "@/modules/wallet/dollars";

export type Method = "split" | "card" | "wallet";
export type SplitProblem = "amount" | "tooMuch" | "cardMinimum";

// Stripe's smallest card charge in US dollars (the server refuses less: card_minimum)
export const CARD_MINIMUM_CENTS = 50;

/** The way to pay picked first: the wallet alone if it covers the order, else wallet and card. */
export function defaultMethod(totalCents: number, balanceCents: number): Method {
  if (balanceCents >= totalCents) return "wallet";
  return balanceCents > 0 ? "split" : "card";
}

/**
 * How much the wallet and the card pay. With "split" the buyer types the wallet part (filled with
 * the whole balance); what is left goes on the card, which must be at least $0.50.
 */
export function splitPayment(
  method: Method,
  totalCents: number,
  balanceCents: number,
  walletText: string,
): { walletCents: number; cardCents: number; problem?: SplitProblem } {
  if (method === "card") return { walletCents: 0, cardCents: totalCents };
  if (method === "wallet") return { walletCents: totalCents, cardCents: 0 };
  const typed = dollarsToCents(walletText);
  if (typed === null || typed <= 0)
    return { walletCents: 0, cardCents: totalCents, problem: "amount" };
  if (typed > Math.min(balanceCents, totalCents)) {
    return { walletCents: 0, cardCents: totalCents, problem: "tooMuch" };
  }
  const cardCents = totalCents - typed;
  if (cardCents > 0 && cardCents < CARD_MINIMUM_CENTS) {
    return { walletCents: typed, cardCents, problem: "cardMinimum" };
  }
  return { walletCents: typed, cardCents };
}
