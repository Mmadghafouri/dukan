import type { ClientSession, Types } from "mongoose";
import { HttpError } from "../../middleware/errors.js";
import { Category } from "../catalog/category.model.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Offer } from "../stores/offer.model.js";
import { Discount, Redemption } from "./discount.model.js";

export type DiscountLine = { offerId: string; totalCents: number };

const refuse = (message: string) => new HttpError(422, "invalid_code", message);
const dollars = (cents: number) => `$${(cents / 100).toFixed(2).replace(/\.00$/, "")}`;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/**
 * Splits a discount across packages in proportion to their eligible totals, rounded to cents;
 * the last eligible package takes the remainder, so the shares always add up to the discount.
 */
export function splitDiscount(discountCents: number, eligibleCents: number[]) {
  const total = sum(eligibleCents);
  const last = eligibleCents.reduce((at, cents, i) => (cents > 0 ? i : at), -1);
  let left = discountCents;
  return eligibleCents.map((cents, i) => {
    if (cents === 0) return 0;
    if (i === last) return left;
    const share = Math.round((discountCents * cents) / total);
    left -= share;
    return share;
  });
}

/** The ids of a category and every category under it. */
async function categoryAndBelow(id: Types.ObjectId) {
  const all = await Category.find().select("parent").lean();
  const found = new Set([String(id)]);
  for (let grew = true; grew;) {
    grew = false;
    for (const c of all) {
      if (c.parent && found.has(String(c.parent)) && !found.has(String(c._id))) {
        found.add(String(c._id));
        grew = true;
      }
    }
  }
  return found;
}

/** Whether each offer is in the code's scope, by offer id. */
async function inScope(scope: { kind: string; id?: Types.ObjectId | null }, offerIds: string[]) {
  if (scope.kind === "cart") return () => true;
  const offers = await Offer.find({ _id: { $in: offerIds } }).lean();
  const target = String(scope.id);
  if (scope.kind === "store") {
    const ok = new Set(offers.filter((o) => String(o.store) === target).map((o) => String(o._id)));
    return (offerId: string) => ok.has(offerId);
  }
  const variants = await Variant.find({ _id: { $in: offers.map((o) => o.variant) } }).lean();
  const products = await Product.find({ _id: { $in: variants.map((v) => v.product) } }).lean();
  const categories = scope.kind === "category" ? await categoryAndBelow(scope.id!) : null;
  const productOk = new Set(
    products
      .filter((p) => (categories ? categories.has(String(p.category)) : String(p._id) === target))
      .map((p) => String(p._id)),
  );
  const productOf = new Map(variants.map((v) => [String(v._id), String(v.product)]));
  const ok = new Set(
    offers
      .filter((o) => productOk.has(productOf.get(String(o.variant)) ?? ""))
      .map((o) => String(o._id)),
  );
  return (offerId: string) => ok.has(offerId);
}

/**
 * Checks a code against every limit for this buyer and cart, and works out the discount and
 * each package's share of it. Refusals are 422 `invalid_code` with a message for the buyer.
 */
export async function checkDiscount(
  code: string,
  user: Types.ObjectId,
  packages: { lines: DiscountLine[] }[],
  { firstOrder }: { firstOrder: boolean },
) {
  const discount = await Discount.findOne({ code: code.trim().toUpperCase() }).lean();
  if (!discount) throw refuse("That code isn’t valid.");
  const now = new Date();
  if (discount.startsAt > now) throw refuse("This code isn’t active yet.");
  if (discount.endsAt && discount.endsAt <= now) throw refuse("This code has ended.");
  if (!discount.active) throw refuse("This code is paused.");
  if (discount.maxUses && discount.usedCount >= discount.maxUses) {
    throw refuse("This code has been used up.");
  }
  if (
    discount.maxUsesPerUser &&
    (await Redemption.countDocuments({ discount: discount._id, user })) >= discount.maxUsesPerUser
  ) {
    throw refuse("You have already used this code.");
  }
  if (discount.firstOrderOnly && !firstOrder) {
    throw refuse("This code is for a first order only.");
  }
  const lines = packages.flatMap((p) => p.lines);
  if (sum(lines.map((l) => l.totalCents)) < discount.minTotalCents) {
    throw refuse(`This code needs an order of ${dollars(discount.minTotalCents)} or more.`);
  }

  const eligible = await inScope(
    { kind: discount.scope?.kind ?? "cart", id: discount.scope?.id },
    lines.map((l) => l.offerId),
  );
  const eligibleCents = packages.map((p) =>
    sum(p.lines.filter((l) => eligible(l.offerId)).map((l) => l.totalCents)),
  );
  const eligibleTotal = sum(eligibleCents);
  if (eligibleTotal === 0) throw refuse("This code doesn’t apply to the items in your cart.");

  const discountCents =
    discount.kind === "percent"
      ? Math.min(
          Math.round((eligibleTotal * discount.percent!) / 100),
          discount.maxCents ?? Infinity,
        )
      : Math.min(discount.amountCents!, eligibleTotal);
  return {
    discount,
    discountCents,
    shares: splitDiscount(discountCents, eligibleCents),
  };
}

/**
 * Counts one use of the code by an order, in the order's transaction. Refuses (422) if the
 * code was used up or the buyer reached their limit since the check.
 */
export async function redeem(
  discountId: Types.ObjectId,
  user: Types.ObjectId,
  order: string,
  session: ClientSession,
) {
  const discount = await Discount.findOneAndUpdate(
    {
      _id: discountId,
      $or: [{ maxUses: null }, { $expr: { $lt: ["$usedCount", "$maxUses"] } }],
    },
    { $inc: { usedCount: 1 } },
    { session },
  );
  if (!discount) throw refuse("This code has been used up.");
  if (
    discount.maxUsesPerUser &&
    (await Redemption.countDocuments({ discount: discountId, user }).session(session)) >=
      discount.maxUsesPerUser
  ) {
    throw refuse("You have already used this code.");
  }
  await Redemption.create([{ discount: discountId, user, order }], { session });
}
