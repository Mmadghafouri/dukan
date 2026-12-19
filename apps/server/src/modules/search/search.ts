import type { Types } from "mongoose";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { Product } from "../catalog/product.model.js";
import { Store } from "../stores/store.model.js";
import { LOCALES } from "../users/user.model.js";
import { productPipeline, searchWords, storePipeline } from "./search.pipeline.js";

type Found = { _id: Types.ObjectId };
const idsOf = (docs: Found[]) => docs.map((doc) => doc._id);

/** Looks for the words as typed and, only when nothing has them, allows typos. */
async function withTypos(find: (fuzzy: boolean) => Promise<Types.ObjectId[]>) {
  const ids = await find(false);
  return ids.length ? { ids, corrected: false } : { ids: await find(true), corrected: true };
}

// shortcut: brands and categories are matched here, without typo tolerance, because a free Atlas
// cluster allows three search indexes; give them indexes on a paid cluster.
/** Whether every word starts a word of the name. */
const startsWords = (words: string[], name = "") => {
  const own = searchWords(name);
  return words.length > 0 && words.every((word) => own.some((w) => w.startsWith(word)));
};

export async function searchBrands(q: string) {
  const words = searchWords(q);
  const brands = await Brand.find().sort({ name: 1 }).lean();
  return brands.filter(({ name }) => startsWords(words, name));
}

/** The categories named so in any language, and the ids of those and of everything below them. */
export async function searchCategories(q: string) {
  const words = searchWords(q);
  const categories = await Category.find().sort({ _id: 1 }).lean();
  const matches = categories.filter(({ name }) =>
    LOCALES.some((locale) => startsWords(words, name[locale] ?? "")),
  );
  const withChildren = (list: typeof categories): Types.ObjectId[] =>
    list.flatMap((c) => [
      c._id,
      ...withChildren(categories.filter((child) => child.parent?.equals(c._id))),
    ]);
  return { matches, ids: withChildren(matches) };
}

/** Live products that match, best first. `corrected` when only a typo-tolerant search found them. */
export async function searchProducts(q: string) {
  const words = searchWords(q);
  if (!words.length) return { ids: [], corrected: false };
  const [brands, categories] = await Promise.all([searchBrands(q), searchCategories(q)]);
  return withTypos(async (fuzzy) =>
    idsOf(
      await Product.aggregate<Found>(productPipeline(words, fuzzy, idsOf(brands), categories.ids)),
    ),
  );
}

/** Stores with this name, best first. */
export async function searchStores(q: string, limit: number) {
  const words = searchWords(q);
  if (!words.length) return [];
  const { ids } = await withTypos(async (fuzzy) =>
    idsOf(await Store.aggregate<Found>(storePipeline(words, fuzzy))),
  );
  const stores = await Store.find({ _id: { $in: ids } }).lean();
  return ids.flatMap((id) => stores.find((s) => s._id.equals(id)) ?? []).slice(0, limit);
}
