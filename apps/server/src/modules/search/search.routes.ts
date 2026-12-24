import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { currentUser, requireAuth } from "../../middleware/auth.js";
import { searchLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { listProducts, loadCatalog, NO_FILTERS } from "../catalog/product-list.js";
import { named, productCard } from "../catalog/products.routes.js";
import { User } from "../users/user.model.js";
import { PopularSearch } from "./popular-search.model.js";
import { searchWords } from "./search.pipeline.js";
import { searchBrands, searchCategories, searchProducts, searchStores } from "./search.js";

const PRODUCTS = 5;
const NAMES = 3;
const POPULAR = 8;
const CLOSEST = 2;
const RECENT = 10;

const search = z.object({ q: z.string().trim().min(1).max(100) });
const forget = search.partial();

const group = named.extend({
  count: z.int().meta({ description: "Products found in it; 0 when only its name matches" }),
});
const suggestResponse = z.object({
  products: z.array(productCard),
  total: z.int().meta({ description: "All products found, for the See all link" }),
  categories: z.array(group),
  brands: z.array(group),
  stores: z.array(group.extend({ logo: z.string().optional(), rating: z.number() })),
});
const didYouMeanResponse = z.object({
  suggestions: z
    .array(z.string())
    .meta({ description: "The closest product titles; empty when the query matches as typed" }),
});
const historyResponse = z.object({
  recent: z.array(z.string()).meta({ description: "Newest first; empty when signed out" }),
  popular: z.array(z.string()).meta({ description: "Most searched first, in the page's language" }),
});

export const searchRouter = Router();

searchRouter.get("/suggest", validate({ query: search }), async (req, res) => {
  const { q } = req.query as z.infer<typeof search>;
  // The catalog read does not need the search: start it now so the two overlap. Its error, if
  // any, reaches listProducts below; this copy only keeps it from going unhandled.
  loadCatalog().catch(() => {});
  const [{ ids }, named, brands, stores] = await Promise.all([
    searchProducts(q),
    searchCategories(q),
    searchBrands(q),
    searchStores(q, NAMES),
  ]);
  // Both share the one catalog read; the categories and stores below come from it too, rather
  // than from more round trips to the database
  const [{ products, total, filters }, [rows, categories]] = await Promise.all([
    listProducts(NO_FILTERS, req.locale, ids),
    loadCatalog(),
  ]);
  // Only the products' own categories, not those above them.
  const found = new Set(ids.map(String));
  const own = new Set(
    rows
      .filter((row) => found.has(String(row.product._id)))
      .map((row) => String(row.product.category)),
  );
  const ownSlugs = categories.filter((c) => own.has(String(c._id))).map((c) => c.slug);

  // Each group starts with the names that match, then where the products found are.
  type Found = { value: string; label: string; count: number };
  const merge = (names: { slug: string; name: string }[], found: Found[], counted = found) => {
    const countOf = new Map(counted.map(({ value, count }) => [value, count]));
    const all = [...names, ...found.map(({ value, label }) => ({ slug: value, name: label }))];
    return [...new Map(all.map((item) => [item.slug, item])).values()]
      .slice(0, NAMES)
      .map(({ slug, name }) => ({ slug, name, count: countOf.get(slug) ?? 0 }));
  };
  const storeGroups = merge(
    stores.map(({ slug, name }) => ({ slug: slug ?? "", name })),
    filters.store,
  );
  // Stores found by name, and stores selling what was found (from the catalog's offers)
  const storeDocs = [...stores, ...rows.flatMap((row) => row.offer?.store ?? [])];

  const body: z.infer<typeof suggestResponse> = {
    products: products.slice(0, PRODUCTS),
    total,
    categories: merge(
      named.matches.map(({ slug, name }) => ({ slug, name: inLocale(name, req.locale) })),
      filters.category
        .filter(({ value }) => ownSlugs.includes(value))
        .sort((a, b) => b.count - a.count),
      filters.category,
    ),
    brands: merge(brands, filters.brand),
    stores: storeGroups.flatMap((group) => {
      const store = storeDocs.find((s) => s.slug === group.slug);
      return store ? [{ ...group, logo: store.logo ?? undefined, rating: store.rating }] : [];
    }),
  };
  res.json(body);
});

searchRouter.get("/did-you-mean", validate({ query: search }), async (req, res) => {
  const { ids, corrected } = await searchProducts((req.query as z.infer<typeof search>).q);
  const { products } = await listProducts(
    NO_FILTERS,
    req.locale,
    corrected ? ids.slice(0, CLOSEST) : [],
  );
  const body: z.infer<typeof didYouMeanResponse> = { suggestions: products.map((p) => p.title) };
  res.json(body);
});

searchRouter.get("/history", async (req, res) => {
  const [current, popular] = await Promise.all([
    currentUser(req),
    PopularSearch.find({ locale: req.locale }).sort({ count: -1, q: 1 }).limit(POPULAR).lean(),
  ]);
  const body: z.infer<typeof historyResponse> = {
    recent: current?.user.recentSearches ?? [],
    popular: popular.map(({ q }) => q),
  };
  res.json(body);
});

searchRouter.post("/history", searchLimit, validate({ body: search }), async (req, res) => {
  const { q } = req.body as z.infer<typeof search>;
  const current = await currentUser(req);
  if (current) {
    const { _id } = current.user;
    await User.updateOne({ _id }, { $pull: { recentSearches: q } });
    await User.updateOne(
      { _id },
      { $push: { recentSearches: { $each: [q], $position: 0, $slice: RECENT } } },
    );
  }
  // Everyone sees the popular searches, so only words found in the catalog are counted.
  const { ids, corrected } = await searchProducts(q);
  if (ids.length && !corrected) {
    await PopularSearch.updateOne(
      { locale: req.locale, q: searchWords(q).join(" ") },
      { $inc: { count: 1 } },
      { upsert: true },
    );
  }
  res.status(204).end();
});

searchRouter.delete("/history", requireAuth, validate({ query: forget }), async (req, res) => {
  const { q } = req.query as z.infer<typeof forget>;
  await User.updateOne(
    { _id: req.user!._id },
    q ? { $pull: { recentSearches: q } } : { recentSearches: [] },
  );
  res.status(204).end();
});

const notValid = errorResponse("The query is empty or longer than 100 characters");

export const searchPaths: ZodOpenApiPathsObject = {
  "/api/search/suggest": {
    get: {
      summary: "Products, categories, brands and stores for the search box, as you type",
      requestParams: { query: search },
      responses: {
        "200": { description: "The matches of each group", content: json(suggestResponse) },
        "400": notValid,
      },
    },
  },
  "/api/search/did-you-mean": {
    get: {
      summary: "The closest product titles for a query with a typo",
      requestParams: { query: search },
      responses: {
        "200": { description: "The suggestions", content: json(didYouMeanResponse) },
        "400": notValid,
      },
    },
  },
  "/api/search/history": {
    get: {
      summary: "The signed-in user's last 10 searches and the popular ones",
      responses: { "200": { description: "The searches", content: json(historyResponse) } },
    },
    post: {
      summary: "Remember a search the visitor ran (Enter), not each letter typed",
      requestBody: { content: json(search) },
      responses: {
        "204": { description: "Remembered" },
        "400": notValid,
        "429": errorResponse("Too many searches"),
      },
    },
    delete: {
      summary: "Forget one of the signed-in user's recent searches, or all without q",
      requestParams: { query: forget },
      responses: {
        "204": { description: "Forgotten" },
        "400": notValid,
        "401": errorResponse("Not signed in"),
        "403": errorResponse("The account is blocked"),
      },
    },
  },
};
