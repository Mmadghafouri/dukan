import { Product } from "../modules/catalog/product.model.js";
import { HomeContent } from "../modules/home/home.model.js";
import { PopularSearch } from "../modules/search/popular-search.model.js";
import { searchWords } from "../modules/search/search.pipeline.js";
import { LOCALES } from "../modules/users/user.model.js";
import { Category } from "../modules/catalog/category.model.js";
import { t } from "./catalog-data.js";

const DAY = 24 * 60 * 60 * 1000;

const SLIDES = [
  {
    product: "nova-x12-pro",
    title: t(
      "Same phone. Five sellers. You choose.",
      "یک گوشی. پنج فروشنده. انتخاب با شما.",
      "الهاتف نفسه. خمسة بائعين. الخيار لك.",
      "هەمان مۆبایل. پێنج فرۆشیار. هەڵبژاردن لای تۆیە.",
    ),
  },
  {
    product: "aurel-studio-wireless-headphones",
    title: t(
      "Same headphones. Three sellers. You choose.",
      "یک هدفون. سه فروشنده. انتخاب با شما.",
      "السماعة نفسها. ثلاثة بائعين. الخيار لك.",
      "هەمان هێدفۆن. سێ فرۆشیار. هەڵبژاردن لای تۆیە.",
    ),
  },
  {
    product: "kite-air-14-laptop",
    title: t(
      "Same laptop. Four sellers. You choose.",
      "یک لپ‌تاپ. چهار فروشنده. انتخاب با شما.",
      "الحاسوب نفسه. أربعة بائعين. الخيار لك.",
      "هەمان لاپتۆپ. چوار فرۆشیار. هەڵبژاردن لای تۆیە.",
    ),
  },
];

// The order of the Home frame; the category rails are from the PRD.
const SECTIONS = [
  { type: "categories" },
  { type: "trust" },
  { type: "flash_deals" },
  { type: "best_sellers" },
  { type: "fashion" },
  { type: "used_deals" },
  { type: "new_arrivals" },
  { type: "category_rail", category: "phones" },
  { type: "category_rail", category: "laptops" },
  { type: "category_rail", category: "audio" },
  { type: "recently_viewed" },
  { type: "top_brands" },
] as const;

// Those of the Home frame.
const FLASH_DEALS = [
  "nova-x12-pro",
  "linen-relaxed-shirt",
  "aurel-studio-wireless-headphones",
  "halden-s-smartwatch-44-mm",
  "midi-wrap-dress",
  "pique-one-espresso-machine",
];

/** Puts the home page back to its seed state. Run seedCatalog first. */
export async function seedHome() {
  const idOf = async (slug: string) => (await Product.findOne({ slug }).orFail())._id;
  const home = (await HomeContent.findById("home")) ?? new HomeContent();
  home.set({
    slides: await Promise.all(
      SLIDES.map(async ({ title, product }) => ({ title, product: await idOf(product) })),
    ),
    sections: SECTIONS,
    // Each seed starts a new week of deals.
    flashDeals: {
      endsAt: new Date(Date.now() + 7 * DAY),
      products: await Promise.all(FLASH_DEALS.map(idOf)),
    },
  });
  await home.save();
}

const NOVA_X12 = t("nova x12", "نوا x12", "نوفا x12", "نۆڤا x12");
const POPULAR_CATEGORIES = [
  "headphones",
  "laptops",
  "smartwatches",
  "shoes",
  "earbuds",
  "tablets",
  "fragrance",
];

/** Gives a new site eight popular searches that all find something. Keeps real counts. */
export async function seedPopularSearches() {
  const names = await Promise.all(
    POPULAR_CATEGORIES.map(async (slug) => (await Category.findOne({ slug }).orFail()).name),
  );
  const popular = [NOVA_X12, ...names];
  for (const locale of LOCALES) {
    for (const [i, name] of popular.entries()) {
      await PopularSearch.updateOne(
        { locale, q: searchWords(name[locale] ?? "").join(" ") },
        { $setOnInsert: { count: popular.length - i } },
        { upsert: true },
      );
    }
  }
}
