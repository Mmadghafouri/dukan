import { Package } from "../orders/order.model.js";

const DAY = 86_400_000;
/** The Best sellers windows, in days. */
export const SALES_WINDOWS = [7, 30] as const;
export type SalesWindow = (typeof SALES_WINDOWS)[number];
/** The claimed bar of a deal counts this many days. */
const CLAIM_DAYS = 7;

/** Units sold per key: a product's in one window, or one offer's. */
type Units = Map<string, number>;

/** A product's place among those that sold in a window: 1 sells most. Ties keep the id order. */
function ranks(units: Units) {
  const order = [...units.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return new Map(order.map(([id], i) => [id, i + 1]));
}

/**
 * Units sold from placed orders, by product for each Best sellers window and the window before it,
 * and by offer for the last 7 days. Cancelled and returned packages do not count; one waiting for
 * a return still does. `productOf` maps an offer id to its product id; an offer it does not know
 * (deleted, or paused and so not in the catalog read) counts for no product.
 */
export async function loadSales(
  productOf: (offer: string) => string | undefined,
  now = new Date(),
) {
  const longest = Math.max(...SALES_WINDOWS);
  const since = new Date(now.getTime() - 2 * longest * DAY);
  // shortcut: reads every package of the last 60 days on each call, fine for a few thousand; keep
  // daily totals per product when orders grow.
  const packages = await Package.find(
    { createdAt: { $gte: since }, status: { $nin: ["cancelled", "returned"] } },
    { createdAt: 1, "items.offer": 1, "items.quantity": 1 },
  ).lean();

  const add = (units: Units, key: string, quantity: number) =>
    units.set(key, (units.get(key) ?? 0) + quantity);
  const current = new Map(SALES_WINDOWS.map((w) => [w, new Map() as Units]));
  const before = new Map(SALES_WINDOWS.map((w) => [w, new Map() as Units]));
  const byOffer: Units = new Map();
  for (const { createdAt, items } of packages) {
    const age = (now.getTime() - createdAt.getTime()) / DAY;
    for (const { offer, quantity } of items) {
      if (age < CLAIM_DAYS) add(byOffer, String(offer), quantity);
      const product = productOf(String(offer));
      if (!product) continue;
      for (const w of SALES_WINDOWS) {
        if (age < w) add(current.get(w)!, product, quantity);
        else if (age < 2 * w) add(before.get(w)!, product, quantity);
      }
    }
  }

  const windows = new Map(
    SALES_WINDOWS.map((w) => {
      const units = current.get(w)!;
      const rank = ranks(units);
      const rankBefore = ranks(before.get(w)!);
      return [
        w,
        {
          units,
          rank,
          /** Places up (positive) or down since the window before; null when new to the ranking. */
          change: (product: string) => {
            const now = rank.get(product);
            const then = rankBefore.get(product);
            return now === undefined || then === undefined ? null : then - now;
          },
        },
      ];
    }),
  );
  return {
    window: (w: SalesWindow) => windows.get(w)!,
    /** Units of a deal sold in the last 7 days ÷ (those + its stock), as a whole percent. */
    claimedPercent: (offer: string, stock: number) => {
      const sold = byOffer.get(offer) ?? 0;
      return sold + stock > 0 ? Math.round((100 * sold) / (sold + stock)) : undefined;
    },
  };
}
export type Sales = Awaited<ReturnType<typeof loadSales>>;
