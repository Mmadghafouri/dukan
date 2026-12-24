import { Router } from "express";
import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { ITEMS } from "../../jobs/advance.js";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale, type Translated } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { ProductType, type ProductTypeDoc } from "../catalog/product-type.model.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import type { Locale } from "../users/user.model.js";
import {
  adminErrors,
  PAGE_SIZE,
  pageQuery,
  requireAdmin,
  searchRegex,
  writeText,
} from "./admin.js";

const STATES = ["live", "no_offers", "hidden"] as const;
const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["all", ...STATES]).default("all"),
  page: pageQuery,
});
const adminProduct = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  image: z.string().optional(),
  brand: z.string(),
  category: z.string(),
  type: z.string().meta({ description: "Its category's product type" }),
  sellers: z.int().meta({ description: "Stores with an offer buyers can order now" }),
  fromCents: z.int().optional().meta({ description: "The lowest of those offers" }),
  status: z.enum(STATES),
});
const listResponse = z.object({
  counts: z.object({ all: z.int(), live: z.int(), no_offers: z.int(), hidden: z.int() }),
  products: z.array(adminProduct),
  total: z.int(),
  page: z.int(),
  pageSize: z.int(),
});

const slugParams = z.object({ slug: z.string().min(1) });
const editBody = z
  .object({
    title: z.string().trim().min(3, "3 to 120 characters").max(120, "3 to 120 characters"),
    description: z.string().trim().max(3000),
    brand: z.string().min(1).meta({ description: "Brand slug" }),
    category: z
      .string()
      .min(1)
      .meta({ description: "Category slug; one with the same product type" }),
    hidden: z.boolean().meta({ description: "Hide it from the store, or show it again" }),
  })
  .partial()
  .meta({
    description:
      "Texts are in the admin's language: the source language re-translates the others, any other language is kept as a hand fix",
  });

const comparisonRow = z.object({
  label: z.string(),
  pending: z.string(),
  existing: z.string(),
  differs: z.boolean(),
});
const pendingProduct = z.object({
  slug: z.string(),
  title: z.string(),
  images: z.array(z.string()),
  brand: z.string(),
  category: z.string(),
  seller: z.string().meta({ description: "The submitting seller's store" }),
  submittedAt: z.iso.datetime(),
  duplicates: z
    .array(
      z.object({
        slug: z.string(),
        title: z.string(),
        image: z.string().optional(),
        comparison: z.array(comparisonRow).meta({ description: "Title, category and each field" }),
      }),
    )
    .meta({ description: "Live products of the same brand with a similar title, closest first" }),
});
const rejectBody = z.object({
  reason: z.string().trim().min(5, "5 to 300 characters").max(300, "5 to 300 characters"),
});
const mergeBody = z.object({
  into: z.string().min(1).meta({ description: "Slug of the live product to merge into" }),
});
const statusResponse = z.object({ slug: z.string(), status: z.string() });

type Lean<T> = T & { _id: Types.ObjectId };
type ProductLean = Lean<{
  title: Translated;
  category: Types.ObjectId;
  values?: Record<string, unknown>;
}>;

/** A field's value as the page shows it: the choice's label, translated text, or the number and unit. */
function display(field: ProductTypeDoc["fields"][number], raw: unknown, locale: Locale): string {
  if (raw == null) return "";
  const choice = field.choices?.find((c) => c.key === raw);
  if (choice) return inLocale(choice.label, locale);
  if (typeof raw === "object") return inLocale(raw as Translated, locale);
  return field.unit ? `${raw} ${field.unit}` : String(raw);
}

/** The side-by-side table of a pending product and a possible duplicate. */
function compare(
  pending: ProductLean,
  existing: ProductLean,
  type: ProductTypeDoc | undefined,
  categoryName: (id: Types.ObjectId) => string,
  locale: Locale,
) {
  const row = (label: string, a: string, b: string) => ({
    label,
    pending: a,
    existing: b,
    differs: a.trim().toLowerCase() !== b.trim().toLowerCase(),
  });
  return [
    row("Title", inLocale(pending.title, locale), inLocale(existing.title, locale)),
    row("Category", categoryName(pending.category), categoryName(existing.category)),
    ...(type?.fields ?? [])
      .filter((f) => !f.removed)
      .map((f) =>
        row(
          inLocale(f.label, locale),
          display(f, pending.values?.[f.key], locale),
          display(f, existing.values?.[f.key], locale),
        ),
      ),
  ];
}

const notPending = () => new HttpError(404, "not_found", "No pending product has this slug");

export const adminProductsRouter = Router();
adminProductsRouter.use(...requireAdmin);

adminProductsRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { q, status, page } = req.query as unknown as z.infer<typeof listQuery>;
  const match: Record<string, unknown> = { status: { $in: ["live", "hidden"] } };
  if (q) {
    const re = searchRegex(q);
    const brands = await Brand.find({ name: re }).distinct("_id");
    match.$or = [
      ...(["en", "fa", "ar", "ckb"] as const).map((l) => ({ [`title.${l}`]: re })),
      { brand: { $in: brands } },
    ];
  }
  // shortcut: works out every matching product's offers on each request; keep a sellers count on
  // the product if the catalog grows past a few thousand.
  const [result] = await Product.aggregate<{
    counts: { _id: (typeof STATES)[number]; n: number }[];
    rows: (ProductLean & {
      slug: string;
      images: string[];
      brand: Types.ObjectId;
      state: (typeof STATES)[number];
      sellers: number;
      fromCents: number | null;
    })[];
  }>([
    { $match: match },
    {
      $lookup: {
        from: "variants",
        localField: "_id",
        foreignField: "product",
        as: "variants",
        pipeline: [{ $project: { _id: 1 } }],
      },
    },
    {
      $lookup: {
        from: "offers",
        localField: "variants._id",
        foreignField: "variant",
        as: "offers",
        pipeline: [
          { $match: { paused: false, stock: { $gt: 0 } } },
          { $project: { store: 1, priceCents: 1 } },
        ],
      },
    },
    {
      $set: {
        sellers: { $size: { $setUnion: ["$offers.store", []] } },
        fromCents: { $min: "$offers.priceCents" },
        state: {
          $switch: {
            branches: [
              { case: { $eq: ["$status", "hidden"] }, then: "hidden" },
              { case: { $eq: [{ $size: "$offers" }, 0] }, then: "no_offers" },
            ],
            default: "live",
          },
        },
      },
    },
    { $project: { variants: 0, offers: 0, description: 0 } },
    {
      $facet: {
        counts: [{ $group: { _id: "$state", n: { $sum: 1 } } }],
        rows: [
          ...(status === "all" ? [] : [{ $match: { state: status } }]),
          { $sort: { _id: 1 } },
          { $skip: (page - 1) * PAGE_SIZE },
          { $limit: PAGE_SIZE },
        ],
      },
    },
  ]);
  const { counts, rows } = result!;
  const n = (s: (typeof STATES)[number]) => counts.find((c) => c._id === s)?.n ?? 0;
  const [brands, categories] = await Promise.all([
    Brand.find({ _id: { $in: rows.map((r) => r.brand) } }, { name: 1 }).lean(),
    Category.find({ _id: { $in: rows.map((r) => r.category) } }, { name: 1, productType: 1 })
      .populate<{ productType: { name: string } }>("productType", "name")
      .lean(),
  ]);
  const all = n("live") + n("no_offers") + n("hidden");
  const body: z.infer<typeof listResponse> = {
    counts: { all, live: n("live"), no_offers: n("no_offers"), hidden: n("hidden") },
    products: rows.map((r) => {
      const category = categories.find((c) => c._id.equals(r.category));
      return {
        id: String(r._id),
        slug: r.slug,
        title: inLocale(r.title, req.locale),
        image: r.images[0],
        brand: brands.find((b) => b._id.equals(r.brand))?.name ?? "",
        category: category ? inLocale(category.name, req.locale) : "",
        type: category?.productType?.name ?? "",
        sellers: r.sellers,
        fromCents: r.fromCents ?? undefined,
        status: r.state,
      };
    }),
    total: status === "all" ? all : n(status),
    page,
    pageSize: PAGE_SIZE,
  };
  res.json(body);
});

adminProductsRouter.get("/pending", async (req, res) => {
  const pending = await Product.find({ status: "pending" }).sort({ createdAt: 1 }).lean();
  const dupeIds = pending.flatMap((p) => p.duplicates ?? []);
  const [dupes, stores] = await Promise.all([
    Product.find({ _id: { $in: dupeIds } }).lean(),
    Store.find({ owner: { $in: pending.map((p) => p.createdBy) } }, { name: 1, owner: 1 }).lean(),
  ]);
  const [brands, categories] = await Promise.all([
    Brand.find({ _id: { $in: pending.map((p) => p.brand) } }, { name: 1 }).lean(),
    Category.find({ _id: { $in: [...pending, ...dupes].map((p) => p.category) } }).lean(),
  ]);
  const types = await ProductType.find({
    _id: { $in: categories.map((c) => c.productType) },
  });
  const categoryName = (id: Types.ObjectId) =>
    inLocale(categories.find((c) => c._id.equals(id))?.name ?? {}, req.locale);
  const typeOf = (id: Types.ObjectId) => {
    const category = categories.find((c) => c._id.equals(id));
    return types.find((t) => category && t._id.equals(category.productType));
  };
  const body: z.infer<typeof pendingProduct>[] = pending.map((p) => ({
    slug: p.slug,
    title: inLocale(p.title, req.locale),
    images: p.images,
    brand: brands.find((b) => b._id.equals(p.brand))?.name ?? "",
    category: categoryName(p.category),
    seller: stores.find((s) => s.owner?.equals(p.createdBy))?.name ?? "",
    submittedAt: p.createdAt.toISOString(),
    duplicates: (p.duplicates ?? []).flatMap((id) => {
      const d = dupes.find((x) => x._id.equals(id));
      // A duplicate hidden or merged since the submission is no longer a candidate.
      if (!d || d.status !== "live") return [];
      return {
        slug: d.slug,
        title: inLocale(d.title, req.locale),
        image: d.images[0],
        comparison: compare(p, d, typeOf(p.category), categoryName, req.locale),
      };
    }),
  }));
  res.json({ products: body });
});

adminProductsRouter.post(
  "/pending/:slug/approve",
  validate({ params: slugParams }),
  async (req, res) => {
    const product = await Product.findOne({ slug: req.params.slug, status: "pending" }).lean();
    // Tells the seller, like auto-processing does; it may have approved it a moment ago.
    if (!product || !(await ITEMS.product.move(String(product._id)))) throw notPending();
    const body: z.infer<typeof statusResponse> = { slug: product.slug, status: "live" };
    res.json(body);
  },
);

adminProductsRouter.post(
  "/pending/:slug/reject",
  validate({ params: slugParams, body: rejectBody }),
  async (req, res) => {
    const { reason } = req.body as z.infer<typeof rejectBody>;
    const product = await Product.findOneAndUpdate(
      { slug: req.params.slug, status: "pending" },
      { status: "rejected", rejectReason: reason },
    );
    if (!product) throw notPending();
    const body: z.infer<typeof statusResponse> = { slug: product.slug, status: "rejected" };
    res.json(body);
  },
);

adminProductsRouter.post(
  "/pending/:slug/merge",
  validate({ params: slugParams, body: mergeBody }),
  async (req, res) => {
    const { into } = req.body as z.infer<typeof mergeBody>;
    const [product, target] = await Promise.all([
      Product.findOne({ slug: req.params.slug, status: "pending" }, { _id: 1 }).lean(),
      Product.findOne({ slug: into, status: "live" }, { _id: 1 }).lean(),
    ]);
    if (!product) throw notPending();
    if (!target) throw new HttpError(404, "not_found", "No live product has that slug");
    const [from, to] = await Promise.all([
      Variant.find({ product: product._id }, { axes: 1 }).lean(),
      Variant.find({ product: target._id }, { axes: 1 }).sort({ _id: 1 }).lean(),
    ]);
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    await mongoose.connection.transaction(async (session) => {
      const merged = await Product.updateOne(
        { _id: product._id, status: "pending" },
        { status: "merged", mergedInto: target._id },
        { session },
      );
      if (!merged.modifiedCount) throw notPending();
      // Each offer goes to the version with the same choices, else to the product's first one.
      for (const variant of from) {
        const match = to.find((v) => same(v.axes, variant.axes)) ?? to[0]!;
        await Offer.updateMany({ variant: variant._id }, { variant: match._id }, { session });
      }
    });
    const body: z.infer<typeof statusResponse> = {
      slug: req.params.slug as string,
      status: "merged",
    };
    res.json(body);
  },
);

adminProductsRouter.patch(
  "/:slug",
  validate({ params: slugParams, body: editBody }),
  async (req, res) => {
    const input = req.body as z.infer<typeof editBody>;
    const product = await Product.findOne({
      slug: req.params.slug,
      status: { $in: ["live", "hidden"] },
    });
    if (!product) throw new HttpError(404, "not_found", "No catalog product has this slug");
    const fields: Record<string, string> = {};
    if (input.brand) {
      const brand = await Brand.findOne({ slug: input.brand }, { _id: 1 }).lean();
      if (brand) product.brand = brand._id;
      else fields.brand = "Pick a brand";
    }
    if (input.category) {
      const [now, next] = await Promise.all([
        Category.findById(product.category, { productType: 1 }).lean(),
        Category.findOne({ slug: input.category }, { productType: 1 }).lean(),
      ]);
      // Its values follow the type's fields, so it may only move within its type.
      if (!next) fields.category = "Pick a category";
      else if (!now?.productType.equals(next.productType)) {
        fields.category = "Pick a category with the same product type";
      } else product.category = next._id;
    }
    if (Object.keys(fields).length) {
      throw new HttpError(400, "invalid_input", "Some fields are not valid", fields);
    }
    if (input.title) writeText(product, "title", req.locale, input.title);
    if (input.description !== undefined) {
      writeText(product, "description", req.locale, input.description);
    }
    if (input.hidden !== undefined) product.status = input.hidden ? "hidden" : "live";
    await product.save();
    const body: z.infer<typeof statusResponse> = { slug: product.slug, status: product.status };
    res.json(body);
  },
);

const pendingErrors = {
  ...adminErrors,
  "404": errorResponse("No pending product has this slug"),
};

export const adminProductsPaths: ZodOpenApiPathsObject = {
  "/api/admin/products": {
    get: {
      summary: "Catalog products (live and hidden) with search, status counts and offers",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "One page of products", content: json(listResponse) },
        "400": errorResponse("Invalid query"),
        ...adminErrors,
      },
    },
  },
  "/api/admin/products/{slug}": {
    patch: {
      summary: "Edit a product's title, description, brand or category, or hide or show it",
      requestParams: { path: slugParams },
      requestBody: { content: json(editBody) },
      responses: {
        "200": { description: "Saved", content: json(statusResponse) },
        "400": errorResponse("Invalid input"),
        ...adminErrors,
        "404": errorResponse("No live or hidden product has this slug"),
      },
    },
  },
  "/api/admin/products/pending": {
    get: {
      summary: "Seller-submitted products waiting for review, oldest first, with likely duplicates",
      responses: {
        "200": {
          description: "The queue",
          content: json(z.object({ products: z.array(pendingProduct) })),
        },
        ...adminErrors,
      },
    },
  },
  "/api/admin/products/pending/{slug}/approve": {
    post: {
      summary: "Approve a pending product: it goes live and the seller is told",
      requestParams: { path: slugParams },
      responses: {
        "200": { description: "Live", content: json(statusResponse) },
        ...pendingErrors,
      },
    },
  },
  "/api/admin/products/pending/{slug}/reject": {
    post: {
      summary: "Reject a pending product with a reason the seller sees",
      requestParams: { path: slugParams },
      requestBody: { content: json(rejectBody) },
      responses: {
        "200": { description: "Rejected", content: json(statusResponse) },
        "400": errorResponse("No reason, or too long"),
        ...pendingErrors,
      },
    },
  },
  "/api/admin/products/pending/{slug}/merge": {
    post: {
      summary: "Merge a pending product into a live one: its offers move onto the live product",
      requestParams: { path: slugParams },
      requestBody: { content: json(mergeBody) },
      responses: {
        "200": { description: "Merged", content: json(statusResponse) },
        "400": errorResponse("Invalid input"),
        ...adminErrors,
        "404": errorResponse("No such pending product, or no such live product to merge into"),
      },
    },
  },
};
