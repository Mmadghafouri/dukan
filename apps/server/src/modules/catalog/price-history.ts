import { model, Schema, type ClientSession, type Types } from "mongoose";
import { Offer } from "../stores/offer.model.js";
import { Variant } from "./variant.model.js";

export const HISTORY_MONTHS = 6;

/**
 * A product's best new and best used price from `at` until the next point: the lowest price in
 * stock and not paused, across all its variants. Null while it has none of that condition.
 */
const pricePointSchema = new Schema({
  product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  at: { type: Date, required: true },
  newCents: { type: Number, default: null },
  usedCents: { type: Number, default: null },
});
pricePointSchema.index({ product: 1, at: -1 });

export const PricePoint = model("PricePoint", pricePointSchema);

type Best = { newCents: number | null; usedCents: number | null };

/** The lowest price among these offers of one condition, or null. */
const lowest = (offers: { condition?: string | null; priceCents: number }[], condition: string) =>
  offers
    .filter((o) => o.condition === condition)
    .reduce<number | null>((low, o) => Math.min(low ?? Infinity, o.priceCents), null);

/** The product's best new and used price now. */
export async function bestPrices(product: Types.ObjectId, session?: ClientSession) {
  const variants = await Variant.find({ product })
    .session(session ?? null)
    .distinct("_id");
  const offers = await Offer.find({ variant: { $in: variants }, paused: false, stock: { $gt: 0 } })
    .select("condition priceCents")
    .session(session ?? null)
    .lean();
  return { newCents: lowest(offers, "new"), usedCents: lowest(offers, "used") } satisfies Best;
}

/**
 * Adds a price point to each product of these offers whose best new or used price is not the one
 * its last point has. Call it after any change to an offer's price, stock or pause, inside the
 * same transaction; a deleted offer must be passed before it is deleted. A fixed number of
 * queries however many products, because checkout runs it inside its transaction.
 */
export async function recordPrices(
  offers: (Types.ObjectId | string)[],
  session?: ClientSession,
  at = new Date(),
) {
  const s = session ?? null;
  const variants = await Offer.find({ _id: { $in: offers } })
    .session(s)
    .distinct("variant");
  const products: Types.ObjectId[] = await Variant.find({ _id: { $in: variants } })
    .session(s)
    .distinct("product");
  if (!products.length) return;

  // One after another: a transaction's session can't run queries in parallel.
  const allVariants = await Variant.find({ product: { $in: products } }, { product: 1 })
    .session(s)
    .lean();
  const inStock = await Offer.find({
    variant: { $in: allVariants.map((v) => v._id) },
    paused: false,
    stock: { $gt: 0 },
  })
    .select("variant condition priceCents")
    .session(s)
    .lean();
  const lastPoints = await PricePoint.aggregate<Best & { _id: Types.ObjectId }>([
    { $match: { product: { $in: products } } },
    { $sort: { product: 1, at: -1 } },
    {
      $group: {
        _id: "$product",
        newCents: { $first: "$newCents" },
        usedCents: { $first: "$usedCents" },
      },
    },
  ]).session(s);

  const productOf = new Map(allVariants.map((v) => [String(v._id), String(v.product)]));
  const last = new Map(lastPoints.map((p) => [String(p._id), p]));
  const points = products.flatMap((product) => {
    const mine = inStock.filter((o) => productOf.get(String(o.variant)) === String(product));
    const best = { newCents: lowest(mine, "new"), usedCents: lowest(mine, "used") };
    const before = last.get(String(product));
    const same =
      before &&
      (before.newCents ?? null) === best.newCents &&
      (before.usedCents ?? null) === best.usedCents;
    return same ? [] : [{ product, at, ...best }];
  });
  if (points.length) await PricePoint.insertMany(points, { session });
}

// The iPhone 16 Pro's six months on the design (new $999 to $899, used $780 to $640), as a share of
// today's price, oldest first.
const NEW_SHAPE = [999, 999, 979, 949, 929, 899].map((d) => d / 899);
const USED_SHAPE = [780, 760, 720, 690, 665, 640].map((d) => d / 640);

/**
 * Replaces the product's price history with six monthly points, on the 1st of each month, that
 * fall to its best prices today. Seed and demo reset only.
 */
export async function seedPriceHistory(product: Types.ObjectId, now = new Date()) {
  const best = await bestPrices(product);
  const scaled = (cents: number | null, share: number) =>
    cents === null ? null : Math.round((cents / 100) * share) * 100;
  await PricePoint.deleteMany({ product });
  await PricePoint.insertMany(
    NEW_SHAPE.map((share, i) => ({
      product,
      at: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (HISTORY_MONTHS - 1 - i))),
      newCents: scaled(best.newCents, share),
      usedCents: scaled(best.usedCents, USED_SHAPE[i]!),
    })),
  );
}

/**
 * The last six months of the product's best prices, oldest first. The point that was current
 * when the six months began is moved to their start, so the line covers the whole window.
 */
export async function priceHistory(product: Types.ObjectId, now = new Date()) {
  const from = new Date(now);
  from.setUTCMonth(from.getUTCMonth() - HISTORY_MONTHS);
  const [before, inside] = await Promise.all([
    PricePoint.findOne({ product, at: { $lt: from } })
      .sort({ at: -1 })
      .lean(),
    PricePoint.find({ product, at: { $gte: from } })
      .sort({ at: 1 })
      .lean(),
  ]);
  const points = [...(before ? [{ ...before, at: from }] : []), ...inside].map(
    ({ at, newCents, usedCents }) => ({
      at: at.toISOString(),
      newCents: newCents ?? null,
      usedCents: usedCents ?? null,
    }),
  );
  const summary = (key: keyof Best) => {
    const prices = points.flatMap((p) => p[key] ?? []);
    if (!prices.length) return null;
    return {
      lowestCents: Math.min(...prices),
      highestCents: Math.max(...prices),
      currentCents: points.at(-1)![key],
    };
  };
  return { points, new: summary("newCents"), used: summary("usedCents") };
}
