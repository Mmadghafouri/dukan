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
    product: "iphone-16-pro",
    title: t(
      "Same phone. Four sellers. You choose.",
      "یک گوشی. چهار فروشنده. انتخاب با شما.",
      "الهاتف نفسه. أربعة بائعين. الخيار لك.",
      "هەمان مۆبایل. چوار فرۆشیار. هەڵبژاردن لای تۆیە.",
    ),
  },
  {
    product: "marshall-monitor-iii-a-n-c",
    title: t(
      "Same headphones. Three sellers. You choose.",
      "یک هدفون. سه فروشنده. انتخاب با شما.",
      "السماعة نفسها. ثلاثة بائعين. الخيار لك.",
      "هەمان هێدفۆن. سێ فرۆشیار. هەڵبژاردن لای تۆیە.",
    ),
  },
  {
    product: "asus-zenbook-a14",
    title: t(
      "Same laptop. Three sellers. You choose.",
      "یک لپ‌تاپ. سه فروشنده. انتخاب با شما.",
      "الحاسوب نفسه. ثلاثة بائعين. الخيار لك.",
      "هەمان لاپتۆپ. سێ فرۆشیار. هەڵبژاردن لای تۆیە.",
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
  "iphone-16-pro",
  "forclaz-women-s-mt100-hooded-down-jacket",
  "marshall-monitor-iii-a-n-c",
  "xiaomi-watch-s4",
  "kiprun-900-trail-running-bag-20-l",
  "zwilling-pro-7-pc-knife-block-set",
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

// Titles keep the model name in Latin letters in every language, so the search term does too.
const IPHONE_16 = t("iphone 16", "iphone 16", "iphone 16", "iphone 16");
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
  const popular = [IPHONE_16, ...names];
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
