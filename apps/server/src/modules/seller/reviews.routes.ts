import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { summarize } from "../reviews/ratings.js";
import { Review } from "../reviews/review.model.js";
import { review, reviewViews, summary } from "../reviews/reviews.routes.js";
import { idParams } from "../votes/votes.js";
import { requireStore, storeErrors, storeOf } from "./seller.js";

const PAGE_SIZE = 10;
// The Reviews page's filter chips.
const FILTERS = {
  all: {},
  needs_reply: { reply: { $exists: false } },
  high: { stars: { $gte: 4 } },
  low: { stars: { $lte: 3 } },
} as const;

const listQuery = z.object({
  filter: z.enum(Object.keys(FILTERS) as [keyof typeof FILTERS]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
});
const replyBody = z.object({ text: z.string().trim().min(1).max(1000) });

const listResponse = z.object({
  summary: summary.extend({
    happyPercent: z.number(),
    replyPercent: z.int().meta({ description: "Reviews with the store's reply" }),
  }),
  reviews: z.array(review).meta({ description: "Newest first" }),
  total: z.int().meta({ description: "Reviews that pass the filter" }),
  page: z.int(),
  pageSize: z.int(),
});

export const sellerReviewsRouter = Router();

sellerReviewsRouter.get("/", ...requireStore, validate({ query: listQuery }), async (req, res) => {
  const { filter, page } = req.query as unknown as z.infer<typeof listQuery>;
  const store = storeOf(res);
  const mine = { store: store._id, hidden: false };
  const [docs, total, all, replied] = await Promise.all([
    Review.find({ ...mine, ...FILTERS[filter] })
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    Review.countDocuments({ ...mine, ...FILTERS[filter] }),
    Review.countDocuments(mine),
    Review.countDocuments({ ...mine, reply: { $exists: true } }),
  ]);
  const body: z.infer<typeof listResponse> = {
    summary: {
      ...summarize(store),
      happyPercent: store.happyPercent,
      replyPercent: all ? Math.round((replied / all) * 100) : 0,
    },
    reviews: await reviewViews(docs, req.locale, req.user!._id),
    total,
    page,
    pageSize: PAGE_SIZE,
  };
  res.json(body);
});

sellerReviewsRouter.put(
  "/:id/reply",
  ...requireStore,
  validate({ params: idParams, body: replyBody }),
  async (req, res) => {
    const { text } = req.body as z.infer<typeof replyBody>;
    const found = await Review.findOne({
      _id: req.params.id,
      store: storeOf(res)._id,
      hidden: false,
    });
    if (!found) throw new HttpError(404, "not_found", "No such review of your store");
    // Written in the panel's language; the save hook translates it into the other three.
    found.set("reply", { text: { [req.locale]: text, source: req.locale }, at: new Date() });
    await found.save();
    const [body] = await reviewViews([found.toObject()], req.locale, req.user!._id);
    res.json(body);
  },
);

export const sellerReviewsPaths: ZodOpenApiPathsObject = {
  "/api/seller/reviews": {
    get: {
      summary:
        "Reviews of the store's offers, with its rating breakdown, happy buyers and reply rate",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "One page of reviews", content: json(listResponse) },
        ...storeErrors,
      },
    },
  },
  "/api/seller/reviews/{id}/reply": {
    put: {
      summary: "Posts or replaces the store's public reply to a review; it is translated on save",
      requestParams: { path: idParams },
      requestBody: { content: json(replyBody) },
      responses: {
        "200": { description: "The review with its reply", content: json(review) },
        "400": errorResponse("Invalid input"),
        ...storeErrors,
      },
    },
  },
};
