import { Category } from "../modules/catalog/category.model.js";
import { Discount } from "../modules/discounts/discount.model.js";
import { Store } from "../modules/stores/store.model.js";

const day = (date: string) => new Date(`${date}T00:00:00Z`);

/**
 * The codes on the admin Discount codes frame, put back to their seed state (uses included).
 * SAVE10 and WELCOME5 are shown on Deals.
 * USED20 ("Used items") is left out: a code's scope is the cart, a category, a product or a store.
 */
export async function seedDiscounts() {
  const audio = (await Category.findOne({ slug: "audio" }).orFail())._id;
  const techhaus = (await Store.findOne({ slug: "techhaus" }).orFail())._id;
  const codes = [
    // 1 Dec to 31 Dec: endsAt is the first moment it no longer works.
    {
      code: "SAVE10",
      kind: "percent",
      percent: 10,
      maxCents: 5000,
      startsAt: day("2026-12-01"),
      endsAt: day("2027-01-01"),
      maxUses: 500,
      usedCount: 132,
      showOnDeals: true,
    },
    {
      code: "WELCOME5",
      kind: "fixed",
      amountCents: 500,
      startsAt: day("2026-11-01"),
      firstOrderOnly: true,
      usedCount: 31,
      showOnDeals: true,
    },
    {
      code: "AUDIO15",
      kind: "percent",
      percent: 15,
      maxCents: 3000,
      scope: { kind: "category", id: audio },
      startsAt: day("2026-12-10"),
      endsAt: day("2026-12-25"),
      maxUses: 200,
      usedCount: 8,
    },
    {
      code: "TECHHAUS10",
      kind: "fixed",
      amountCents: 1000,
      scope: { kind: "store", id: techhaus },
      minTotalCents: 10000,
      startsAt: day("2026-12-01"),
      endsAt: day("2026-12-21"),
      maxUses: 150,
      usedCount: 12,
      active: false,
    },
    {
      code: "AUTUMN25",
      kind: "percent",
      percent: 25,
      maxCents: 6000,
      startsAt: day("2026-10-01"),
      endsAt: day("2026-11-11"),
      maxUses: 250,
      usedCount: 250,
    },
  ];
  for (const seed of codes) {
    // Saved, not updateOne, so the model's checks run; overwrite keeps the id but drops every
    // field not given, defaults included, so they are given here.
    const doc = (await Discount.findOne({ code: seed.code })) ?? new Discount();
    doc.overwrite({
      scope: { kind: "cart" },
      minTotalCents: 0,
      firstOrderOnly: false,
      active: true,
      showOnDeals: false,
      ...seed,
    });
    await doc.save();
  }
}
