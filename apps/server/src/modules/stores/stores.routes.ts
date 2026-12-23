import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { currentUser } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Category } from "../catalog/category.model.js";
import { listProducts, NO_FILTERS } from "../catalog/product-list.js";
import { named, option } from "../catalog/products.routes.js";
import { summarize } from "../reviews/ratings.js";
import { listReviews, reviewPage, reviewQuery, summary } from "../reviews/reviews.routes.js";
import { Offer } from "./offer.model.js";
import { Store } from "./store.model.js";

const slugParams = z.object({ slug: z.string() });

const storeResponse = z
  .object({
    slug: z.string(),
    name: z.string(),
    logo: z.string().optional(),
    city: z.string().optional(),
    description: z.string().optional(),
    startedAt: z.iso.datetime(),
    trust: z.object({
      rating: z.number(),
      ratingCount: z.int(),
      happyPercent: z.number(),
      handlingDays: z
        .int()
        .optional()
        .meta({ description: "Average of its offers, in whole days; left out without offers" }),
      soldCount: z.int(),
      replyHours: z.number().optional(),
    }),
    warrantyMonths: z
      .int()
      .meta({ description: "The longest seller warranty among its offers; 0 for none" }),
    productCount: z.int(),
    categories: z.array(option).meta({
      description: "The level below the departments, such as Phones; most products first",
    }),
    brands: z.array(named.extend({ count: z.int() })).meta({ description: "Most products first" }),
  })
  .meta({ id: "Store" });

export const storesRouter = Router();

storesRouter.get("/:slug", validate({ params: slugParams }), async (req, res) => {
  const slug = req.params.slug as string;
  const store = await Store.findOne({ slug }).lean();
  if (!store) throw new HttpError(404, "not_found", "No such store");

  const [{ total, filters }, categories, [offers]] = await Promise.all([
    listProducts({ ...NO_FILTERS, store: [slug] }, req.locale),
    Category.find().select("slug parent").lean(),
    Offer.aggregate<{ days: number; warranty: number }>([
      { $match: { store: store._id, paused: false } },
      {
        $group: {
          _id: null,
          days: { $avg: "$handlingDays" },
          warranty: { $max: "$warrantyMonths" },
        },
      },
    ]),
  ]);
  const departments = new Set(categories.filter((c) => !c.parent).map((c) => String(c._id)));
  const shown = new Set(
    categories.filter((c) => departments.has(String(c.parent))).map((c) => c.slug),
  );

  const body: z.infer<typeof storeResponse> = {
    slug,
    name: store.name,
    logo: store.logo ?? undefined,
    city: store.city ?? undefined,
    description: store.description ? inLocale(store.description, req.locale) : undefined,
    startedAt: store.startedAt.toISOString(),
    trust: {
      rating: store.rating,
      ratingCount: store.ratingCount,
      happyPercent: store.happyPercent,
      handlingDays: offers && Math.round(offers.days),
      // Stores saved before this field existed do not have it, and lean() adds no defaults.
      soldCount: store.soldCount ?? 0,
      replyHours: store.replyHours ?? undefined,
    },
    warrantyMonths: offers?.warranty ?? 0,
    productCount: total,
    categories: filters.category
      .filter(({ value }) => shown.has(value))
      .sort((a, b) => b.count - a.count),
    brands: filters.brand.map(({ value, label, count }) => ({ slug: value, name: label, count })),
  };
  res.json(body);
});

const storeReviews = reviewPage.extend({
  summary: summary.extend({
    happyPercent: z.int().meta({ description: "Reviewers who would recommend the store" }),
    cancelPercent: z.number().meta({ description: "Orders cancelled, such as 0.4" }),
  }),
});

storesRouter.get(
  "/:slug/reviews",
  validate({ params: slugParams, query: reviewQuery }),
  async (req, res) => {
    const store = await Store.findOne({ slug: req.params.slug as string }).lean();
    if (!store) throw new HttpError(404, "not_found", "No such store");
    const query = req.query as unknown as z.infer<typeof reviewQuery>;
    const viewer = (await currentUser(req))?.user._id;
    const totals = summarize(store);
    const body: z.infer<typeof storeReviews> = {
      summary: {
        ...totals,
        happyPercent: totals.recommendPercent,
        // Stores saved before this field existed do not have it, and lean() adds no defaults.
        cancelPercent: store.cancelPercent ?? 0,
      },
      ...(await listReviews({ store: store._id }, query, req.locale, viewer)),
    };
    res.json(body);
  },
);

export const storesPaths: ZodOpenApiPathsObject = {
  "/api/stores/{slug}": {
    get: {
      summary:
        "A store's card, trust figures, categories and brands; its products are in /products",
      requestParams: { path: slugParams },
      responses: {
        "200": { description: "The store", content: json(storeResponse) },
        "404": errorResponse("No store has this slug"),
      },
    },
  },
  "/api/stores/{slug}/reviews": {
    get: {
      summary:
        "A store's rating breakdown, happy-buyer share and cancel rate, with one page of the reviews of what it sold",
      requestParams: { path: slugParams, query: reviewQuery },
      responses: {
        "200": { description: "The summary and the reviews", content: json(storeReviews) },
        "400": errorResponse("Invalid input"),
        "404": errorResponse("No store has this slug"),
      },
    },
  },
};
