import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { currentUser, requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Product } from "../catalog/product.model.js";
import { Order, Package } from "../orders/order.model.js";
import { CONDITIONS, GRADES, Offer } from "../stores/offer.model.js";
import { blobPhoto, checkOwnPhotos } from "../uploads/uploads.routes.js";
import { type Locale, User } from "../users/user.model.js";
import { readerTranslations, translation } from "../translations/reader-translations.js";
import {
  castVote,
  idParams,
  myVote,
  report,
  reportBody,
  reportPaths,
  votePaths,
  voteBody,
  votesOf,
} from "../votes/votes.js";
import { shortName, summarize, tally } from "./ratings.js";
import { MAX_REVIEW_PHOTOS, Review, type ReviewShape } from "./review.model.js";

const PAGE_SIZE = 10;
const REVIEW_SORTS = ["newest", "helpful", "highest", "lowest"] as const;
const SORT_BY = {
  newest: { createdAt: -1 },
  helpful: { likes: -1, createdAt: -1 },
  highest: { stars: -1, createdAt: -1 },
  lowest: { stars: 1, createdAt: -1 },
} as const;

export const reviewQuery = z.object({
  sort: z.enum(REVIEW_SORTS).default("newest"),
  stars: z.coerce.number().int().min(1).max(5).optional().meta({ description: "Only this rating" }),
  photos: z.literal("true").optional().meta({ description: "Only reviews with photos" }),
  condition: z
    .enum(CONDITIONS)
    .optional()
    .meta({ description: "Only reviews of new or used items" }),
  page: z.coerce.number().int().min(1).default(1),
});
const listQuery = reviewQuery.extend({ product: z.string().meta({ description: "Its slug" }) });

const line = z.string().trim().min(1).max(200);
const contentBody = z.object({
  stars: z.int().min(1).max(5),
  title: z.string().trim().min(1).max(120),
  text: z.string().trim().min(1).max(3000),
  pros: z.array(line).max(10).default([]),
  cons: z.array(line).max(10).default([]),
  photos: z.array(blobPhoto).max(MAX_REVIEW_PHOTOS).default([]),
  recommend: z.boolean().optional(),
});
const createBody = contentBody.extend({
  package: z.string().regex(/^[0-9a-f]{24}$/, "Not a package id"),
  offer: z
    .string()
    .regex(/^[0-9a-f]{24}$/, "Not an offer id")
    .meta({ description: "The order line: the offer bought in that package" }),
});

export const summary = z
  .object({
    average: z.number(),
    count: z.int(),
    bars: z.array(z.object({ stars: z.int(), count: z.int(), percent: z.int() })).meta({
      description: "Five stars first",
    }),
    recommendPercent: z.int(),
  })
  .meta({ id: "ReviewSummary" });

export const review = z
  .object({
    id: z.string(),
    author: z.string().meta({ description: "First name and last initial, such as Sara K." }),
    stars: z.int(),
    title: z.string(),
    text: z.string(),
    pros: z.array(z.string()),
    cons: z.array(z.string()),
    photos: z.array(z.string()),
    recommend: z.boolean().optional(),
    translated: translation.optional(),
    product: z.object({ slug: z.string(), title: z.string(), image: z.string().optional() }),
    options: z
      .array(z.object({ label: z.string(), value: z.string() }))
      .meta({ description: "The variant bought, such as Colour: Graphite" }),
    condition: z.enum(CONDITIONS),
    grade: z.enum(GRADES).optional(),
    store: z.object({ name: z.string(), slug: z.string() }),
    reply: z
      .object({ text: z.string(), createdAt: z.iso.datetime() })
      .optional()
      .meta({ description: "The store's public reply" }),
    likes: z.int(),
    dislikes: z.int(),
    myVote,
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "Review" });

const mine = z.object({ reviews: z.array(review).meta({ description: "Newest first" }) });

const toReviewQuery = z.object({
  product: z.string().optional().meta({ description: "Only lines of this product (its slug)" }),
});
const toReview = z.object({
  lines: z
    .array(
      z.object({
        package: z.string(),
        offer: z.string(),
        orderNumber: z.string(),
        productSlug: z.string(),
        title: z.string(),
        image: z.string().optional(),
        options: z.array(z.object({ label: z.string(), value: z.string() })),
        condition: z.enum(CONDITIONS).optional(),
        grade: z.enum(GRADES).optional(),
        store: z.object({ name: z.string(), slug: z.string() }),
        deliveredAt: z.iso.datetime(),
      }),
    )
    .meta({ description: "Delivered order lines without a review, latest delivery first" }),
});

export const reviewPage = z.object({
  reviews: z.array(review),
  total: z.int().meta({ description: "Reviews that pass the filters" }),
  page: z.int(),
  pageSize: z.int(),
});
const productReviews = reviewPage.extend({ summary });

/** One page of the reviews that are not hidden and match `where` (a product or a store). */
export async function listReviews(
  where: { product: Types.ObjectId } | { store: Types.ObjectId },
  query: z.infer<typeof reviewQuery>,
  locale: Locale,
  viewer?: Types.ObjectId,
): Promise<z.infer<typeof reviewPage>> {
  const filter = {
    ...where,
    hidden: false,
    ...(query.stars && { stars: query.stars }),
    ...(query.photos && { "photos.0": { $exists: true } }),
    ...(query.condition && { condition: query.condition }),
  };
  const [docs, total] = await Promise.all([
    Review.find(filter)
      .sort(SORT_BY[query.sort])
      .skip((query.page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    Review.countDocuments(filter),
  ]);
  const [views, translated] = await Promise.all([
    reviewViews(docs, locale, viewer),
    readerTranslations(Review as never, docs, locale, true),
  ]);
  return {
    reviews: views.map((r) => ({ ...r, translated: translated.get(r.id) })),
    total,
    page: query.page,
    pageSize: PAGE_SIZE,
  };
}

// Without translations: lean reads give a plain object where the schema says Map, and views skip them
export type ReviewDoc = Omit<ReviewShape, "translations"> & {
  _id: Types.ObjectId;
  createdAt: Date;
};

/** Reviews as the API sends them, with each writer's short name and the reader's votes. */
export async function reviewViews(
  docs: ReviewDoc[],
  locale: Locale,
  viewer?: Types.ObjectId,
): Promise<z.infer<typeof review>[]> {
  const [users, products, mine] = await Promise.all([
    User.find({ _id: { $in: docs.map((r) => r.user) } }, { name: 1 }).lean(),
    Product.find(
      { _id: { $in: docs.map((r) => r.product) } },
      { slug: 1, title: 1, images: { $slice: 1 } },
    ).lean(),
    votesOf(
      viewer,
      docs.map((r) => r._id),
    ),
  ]);
  const nameOf = new Map(users.map((u) => [String(u._id), u.name]));
  const productOf = new Map(products.map((p) => [String(p._id), p]));
  return docs.map((r) => {
    const product = productOf.get(String(r.product));
    return {
      id: String(r._id),
      author: shortName(nameOf.get(String(r.user)) ?? ""),
      stars: r.stars,
      title: r.title,
      text: r.text,
      pros: r.pros,
      cons: r.cons,
      photos: r.photos,
      recommend: r.recommend ?? undefined,
      product: {
        slug: product?.slug ?? "",
        title: product ? inLocale(product.title, locale) : "",
        image: product?.images[0],
      },
      options: r.options.map((o) => ({ label: o.label ?? "", value: o.value ?? "" })),
      condition: r.condition,
      grade: r.grade ?? undefined,
      store: { name: r.storeSnapshot?.name ?? "", slug: r.storeSnapshot?.slug ?? "" },
      reply: r.reply
        ? { text: inLocale(r.reply.text, locale), createdAt: r.reply.at.toISOString() }
        : undefined,
      likes: r.likes,
      dislikes: r.dislikes,
      myVote: mine.get(String(r._id)),
      createdAt: r.createdAt.toISOString(),
    };
  });
}

export const reviewsRouter = Router();

reviewsRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const query = req.query as unknown as z.infer<typeof listQuery>;
  const product = await Product.findOne({ slug: query.product, status: "live" }).lean();
  if (!product) throw new HttpError(404, "not_found", "No such product");
  const viewer = (await currentUser(req))?.user._id;
  const body: z.infer<typeof productReviews> = {
    summary: summarize(product),
    ...(await listReviews({ product: product._id }, query, req.locale, viewer)),
  };
  res.json(body);
});

reviewsRouter.get("/mine", requireAuth, async (req, res) => {
  const docs = await Review.find({ user: req.user!._id }).sort({ createdAt: -1 }).lean();
  const body: z.infer<typeof mine> = {
    reviews: await reviewViews(docs, req.locale, req.user!._id),
  };
  res.json(body);
});

reviewsRouter.get(
  "/to-review",
  requireAuth,
  validate({ query: toReviewQuery }),
  async (req, res) => {
    const { product } = req.query as z.infer<typeof toReviewQuery>;
    const user = req.user!._id;
    const packages = await Package.find({
      user,
      deliveredAt: { $exists: true },
      ...(product && { "items.productSlug": product }),
    })
      .sort({ deliveredAt: -1 })
      .lean();
    const [reviewed, orders] = await Promise.all([
      Review.find(
        { package: { $in: packages.map((p) => p._id) } },
        { package: 1, offer: 1 },
      ).lean(),
      Order.find({ _id: { $in: packages.map((p) => p.order) } }, { number: 1 }).lean(),
    ]);
    const done = new Set(reviewed.map((r) => `${String(r.package)}:${String(r.offer)}`));
    const numberOf = new Map(orders.map((o) => [String(o._id), o.number]));
    const body: z.infer<typeof toReview> = {
      lines: packages.flatMap((p) =>
        p.items
          .filter(
            (i) =>
              i.productSlug &&
              (!product || i.productSlug === product) &&
              !done.has(`${String(p._id)}:${String(i.offer)}`),
          )
          .map((i) => ({
            package: String(p._id),
            offer: String(i.offer),
            orderNumber: numberOf.get(String(p.order)) ?? "",
            productSlug: i.productSlug!,
            title: i.title ?? "",
            image: i.image ?? undefined,
            options: i.options.map((o) => ({ label: o.label ?? "", value: o.value ?? "" })),
            condition: i.condition ?? undefined,
            grade: i.grade ?? undefined,
            store: { name: p.storeSnapshot?.name ?? "", slug: p.storeSnapshot?.slug ?? "" },
            deliveredAt: p.deliveredAt!.toISOString(),
          })),
      ),
    };
    res.json(body);
  },
);

reviewsRouter.post("/", requireAuth, validate({ body: createBody }), async (req, res) => {
  const user = req.user!._id;
  const input = req.body as z.infer<typeof createBody>;
  checkOwnPhotos(req.user!.id, input.photos);

  // Verified buyers only: the package is the user's, and it was delivered.
  const pkg = await Package.findOne({ _id: input.package, user }).lean();
  const item = pkg?.items.find((i) => String(i.offer) === input.offer);
  if (!pkg || !item) throw new HttpError(404, "not_found", "No such item in your orders");
  if (!pkg.deliveredAt) {
    throw new HttpError(409, "not_delivered", "You can review an item once it is delivered");
  }
  const [product, offer] = await Promise.all([
    Product.findOne({ slug: item.productSlug }, { _id: 1 }).lean(),
    Offer.findById(item.offer, { variant: 1 }).lean(),
  ]);
  if (!product) throw new HttpError(404, "not_found", "This product is no longer listed");

  let created;
  try {
    created = await Review.create({
      // package and offer are replaced by the ids found above.
      ...input,
      lang: req.locale,
      user,
      product: product._id,
      package: pkg._id,
      offer: item.offer,
      variant: offer?.variant,
      options: item.options,
      store: pkg.store,
      storeSnapshot: { name: pkg.storeSnapshot?.name, slug: pkg.storeSnapshot?.slug },
      condition: item.condition ?? undefined,
      grade: item.grade ?? undefined,
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw new HttpError(409, "already_reviewed", "You already reviewed this item");
    }
    throw err;
  }
  await tally(created, 1);
  const [body] = await reviewViews([created.toObject()], req.locale, user);
  res.status(201).json(body);
});

/** The signed-in user's own review, or 404. */
async function ownReview(req: { params: { id?: unknown }; user?: { _id: Types.ObjectId } }) {
  const found = await Review.findOne({ _id: req.params.id as string, user: req.user!._id });
  if (!found) throw new HttpError(404, "not_found", "No such review of yours");
  return found;
}

reviewsRouter.put(
  "/:id",
  requireAuth,
  validate({ params: idParams, body: contentBody }),
  async (req, res) => {
    const input = req.body as z.infer<typeof contentBody>;
    checkOwnPhotos(req.user!.id, input.photos);
    const found = await ownReview(req);
    // A hidden review is already out of the totals.
    if (!found.hidden) await tally(found, -1);
    // Written again: on this page's language, and earlier translations no longer match
    found.set({
      ...input,
      recommend: input.recommend ?? null,
      lang: req.locale,
      translations: undefined,
    });
    await found.save();
    if (!found.hidden) await tally(found, 1);
    const [body] = await reviewViews([found.toObject()], req.locale, req.user!._id);
    res.json(body);
  },
);

reviewsRouter.delete("/:id", requireAuth, validate({ params: idParams }), async (req, res) => {
  const found = await ownReview(req);
  await found.deleteOne();
  if (!found.hidden) await tally(found, -1);
  res.status(204).end();
});

reviewsRouter.put(
  "/:id/vote",
  requireAuth,
  validate({ params: idParams, body: voteBody }),
  async (req, res) => {
    const { value } = req.body as z.infer<typeof voteBody>;
    res.json(await castVote(Review, "review", req.params.id as string, req.user!._id, value));
  },
);

reviewsRouter.post(
  "/:id/report",
  requireAuth,
  validate({ params: idParams, body: reportBody }),
  async (req, res) => {
    const { reason } = req.body as z.infer<typeof reportBody>;
    await report(Review, "review", req.params.id as string, req.user!._id, reason);
    res.status(204).end();
  },
);

export const reviewsPaths: ZodOpenApiPathsObject = {
  "/api/reviews": {
    get: {
      summary: "A product's review summary and one page of its reviews, sorted and filtered",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "The summary and the reviews", content: json(productReviews) },
        "400": errorResponse("Invalid input"),
        "404": errorResponse("No live product has this slug"),
      },
    },
    post: {
      summary: "Review a delivered order line; once per line, verified buyers only",
      description:
        "Photos are uploaded first with POST /api/uploads. The variant, store and condition are taken from the package.",
      requestBody: { content: json(createBody) },
      responses: {
        "201": { description: "The review", content: json(review) },
        "400": errorResponse("Invalid input, or photos that are not the user's uploads"),
        "401": errorResponse("Not signed in"),
        "404": errorResponse("Not an item in the user's orders"),
        "409": errorResponse("Not delivered yet, or already reviewed"),
      },
    },
  },
  "/api/reviews/to-review": {
    get: {
      summary: "The signed-in buyer's delivered order lines that have no review yet",
      requestParams: { query: toReviewQuery },
      responses: {
        "200": { description: "The lines", content: json(toReview) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
      },
    },
  },
  "/api/reviews/mine": {
    get: {
      summary: "The signed-in user's reviews, hidden ones too",
      responses: {
        "200": { description: "The reviews", content: json(mine) },
        "401": errorResponse("Not signed in"),
      },
    },
  },
  "/api/reviews/{id}": {
    put: {
      summary: "Change your review; the product's and store's totals follow",
      requestParams: { path: idParams },
      requestBody: { content: json(contentBody) },
      responses: {
        "200": { description: "The review", content: json(review) },
        "400": errorResponse("Invalid input, or photos that are not the user's uploads"),
        "401": errorResponse("Not signed in"),
        "404": errorResponse("Not a review of yours"),
      },
    },
    delete: {
      summary: "Delete your review and take it out of the totals",
      requestParams: { path: idParams },
      responses: {
        "204": { description: "Deleted" },
        "401": errorResponse("Not signed in"),
        "404": errorResponse("Not a review of yours"),
      },
    },
  },
  ...votePaths("/api/reviews/{id}", "review"),
  ...reportPaths("/api/reviews/{id}", "review"),
};
