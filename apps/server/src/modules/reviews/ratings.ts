import type { ClientSession, Types } from "mongoose";
import { Product } from "../catalog/product.model.js";
import { Store } from "../stores/store.model.js";

/** The running totals a product and a store keep. `stars[0]` counts one-star ratings. */
export type Totals = {
  stars?: number[] | null;
  recommendYes?: number | null;
  recommendCount?: number | null;
};

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

/** Average to one decimal, the count, each star's bar (5 first) and the share who recommend. */
export function summarize({ stars, recommendYes, recommendCount }: Totals) {
  const counts = stars?.length === 5 ? stars : [0, 0, 0, 0, 0];
  const count = counts.reduce((a, n) => a + n, 0);
  const sum = counts.reduce((a, n, i) => a + n * (i + 1), 0);
  return {
    average: count ? Math.round((sum / count) * 10) / 10 : 0,
    count,
    bars: [5, 4, 3, 2, 1].map((s) => ({
      stars: s,
      count: counts[s - 1]!,
      percent: percent(counts[s - 1]!, count),
    })),
    recommendPercent: percent(recommendYes ?? 0, recommendCount ?? 0),
  };
}

type Counted = {
  product: Types.ObjectId;
  store: Types.ObjectId;
  stars: number;
  recommend?: boolean | null;
};

/**
 * Adds a review to (1) or takes it from (-1) its product's and store's totals, and refreshes the
 * rating, count and happy-buyer share that cards and the store page show.
 */
export async function tally(review: Counted, sign: 1 | -1, session?: ClientSession) {
  const $inc: Record<string, number> = { [`stars.${review.stars - 1}`]: sign };
  if (review.recommend != null) {
    $inc.recommendCount = sign;
    $inc.recommendYes = review.recommend ? sign : 0;
  }
  const options = { returnDocument: "after", session, timestamps: false } as const;
  const product = await Product.findByIdAndUpdate(review.product, { $inc }, options);
  if (product) {
    const { average, count } = summarize(product);
    await Product.updateOne(
      { _id: product._id },
      { rating: average, ratingCount: count },
      { session, timestamps: false },
    );
  }
  const store = await Store.findByIdAndUpdate(review.store, { $inc }, options);
  if (store) {
    const { average, count, recommendPercent } = summarize(store);
    await Store.updateOne(
      { _id: store._id },
      { rating: average, ratingCount: count, happyPercent: recommendPercent },
      { session, timestamps: false },
    );
  }
}

/** "Sara Karimi" → "Sara K.", as reviews and answers show their writers. */
export const shortName = (name: string) => {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0]!.toUpperCase()}.` : first;
};
