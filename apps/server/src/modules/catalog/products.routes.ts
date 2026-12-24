import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { currentUser } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { CONDITIONS, GRADES } from "../stores/offer.model.js";
import { searchProducts } from "../search/search.js";
import { recordVisit } from "../visits/visits.js";
import { HISTORY_MONTHS, priceHistory } from "./price-history.js";
import { openProduct } from "./product-detail.js";
import { Product } from "./product.model.js";
import { CONDITION_FILTERS, listProducts, loadCatalog, SORTS } from "./product-list.js";
import { FIELD_KINDS } from "./product-type.model.js";

/** A filter that takes several values: ?brand=nova&brand=orra. One value arrives as a string. */
const many = <T extends z.ZodType<string>>(value: T) =>
  z.preprocess((v) => (typeof v === "string" ? [v] : v), z.array(value).default([]));
const cents = z.coerce.number().int().min(0).optional();

const listQuery = z.object({
  q: z.string().trim().max(100).optional().meta({
    description: "Search words in any language; typos are allowed when nothing matches as typed",
  }),
  category: z.string().optional().meta({ description: "Slug; includes the categories below it" }),
  brand: many(z.string()).meta({ description: "Brand slugs, any of them" }),
  store: many(z.string()).meta({ description: "Store slugs, any of them" }),
  slug: many(z.string())
    .refine((slugs) => slugs.length <= 50, "Up to 50 slugs")
    .meta({ description: "Only these products, in this order (a guest's recent visits)" }),
  condition: many(z.enum(CONDITION_FILTERS)).meta({
    description: "Any of them; used covers every grade",
  }),
  field: many(z.string().regex(/^[^:]+:.+$/, "Use key:value")).meta({
    description:
      "A filter field of the category's type as key:value, or key:min-max for a number field " +
      "(either end may be left out). Without a category only colour works; other keys are ignored",
  }),
  minPriceCents: cents,
  maxPriceCents: cents,
  rating: z.coerce.number().int().min(1).max(4).optional().meta({
    description: "This many stars and up",
  }),
  inStock: z.literal("true").optional(),
  discount: z.literal("true").optional(),
  sort: z.enum(SORTS).default("relevance"),
  page: z.coerce.number().int().min(1).default(1),
});

const count = z.int().meta({ description: "Products it would show with the other filters on" });
export const option = z.object({ value: z.string(), label: z.string(), count });
const range = z.object({ min: z.number(), max: z.number() });

export const productCard = z
  .object({
    slug: z.string(),
    title: z.string(),
    brand: z.string(),
    image: z.string().optional(),
    rating: z.number(),
    ratingCount: z.int(),
    offer: z
      .object({
        id: z.string(),
        priceCents: z.int(),
        compareAtCents: z.int().optional(),
        condition: z.enum(CONDITIONS),
        grade: z.enum(GRADES).optional(),
        inStock: z.boolean(),
        stock: z.int(),
        store: z.string(),
      })
      .optional()
      .meta({ description: "The best offer that passes the filters, a new one if there is" }),
    usedFromCents: z.int().optional(),
    newFromCents: z
      .int()
      .optional()
      .meta({ description: "Lowest new price in stock, whatever the filters" }),
    sellerCount: z.int().meta({ description: "Stores with a matching offer in stock" }),
  })
  .meta({ id: "ProductCard" });

const listResponse = z.object({
  products: z.array(productCard),
  total: z.int(),
  page: z.int(),
  pageSize: z.int(),
  filters: z.object({
    category: z.array(option),
    brand: z.array(option),
    store: z.array(option),
    condition: z.array(z.object({ value: z.enum(CONDITION_FILTERS), count })),
    rating: z.array(z.object({ value: z.string(), count })),
    inStock: count,
    discount: count,
    price: range.optional().meta({ description: "In cents" }),
    fields: z.array(
      z.object({
        key: z.string(),
        label: z.string(),
        kind: z.enum(FIELD_KINDS),
        unit: z.string().optional(),
        options: z.array(option).optional().meta({ description: "Text and choice fields" }),
        range: range.optional().meta({ description: "Number fields" }),
      }),
    ),
  }),
});

export const named = z.object({ slug: z.string(), name: z.string() });

const offer = z
  .object({
    id: z.string(),
    best: z.boolean().meta({ description: "The buy box offer of this variant and condition" }),
    grade: z.enum(GRADES).optional().meta({ description: "Used offers only" }),
    priceCents: z.int(),
    compareAtCents: z.int().optional(),
    stock: z.int(),
    handlingDays: z.int(),
    warrantyMonths: z.int().meta({ description: "0 for no seller warranty" }),
    photos: z.array(z.string()).meta({ description: "The seller's own; empty for a new offer" }),
    note: z.string().optional().meta({ description: "The condition note of a used offer" }),
    store: named.extend({
      logo: z.string().optional(),
      rating: z.number(),
      happyPercent: z.number(),
    }),
  })
  .meta({ id: "Offer" });
const offers = z.array(offer).meta({
  description: "Cheapest first, sold-out offers last. None is best when all are sold out",
});

const detailResponse = z
  .object({
    slug: z.string(),
    title: z.string(),
    description: z.string().optional(),
    images: z.array(z.string()),
    brand: named,
    categories: z.array(named).meta({ description: "From the department down to its own" }),
    rating: z.number(),
    ratingCount: z.int(),
    soldCount: z.int(),
    axes: z
      .array(
        z.object({
          key: z.string(),
          label: z.string(),
          options: z.array(z.object({ value: z.string(), label: z.string() })),
        }),
      )
      .meta({ description: "What the buyer picks, such as colour and storage" }),
    variants: z.array(
      z.object({
        id: z.string(),
        axes: z.record(z.string(), z.string()).meta({ description: "Option value by axis key" }),
        image: z
          .string()
          .optional()
          .meta({ description: "The one of the product's pictures that shows this variant" }),
        new: offers,
        used: offers,
      }),
    ),
    specs: z
      .array(
        z.object({
          key: z.string(),
          label: z.string(),
          value: z.union([z.string(), z.number()]),
          unit: z.string().optional(),
        }),
      )
      .meta({ description: "In the order of the product type, without the axes" }),
    similar: z.array(productCard),
  })
  .meta({ id: "Product" });
const slugParams = z.object({ slug: z.string() });

const priceSummary = z
  .object({
    lowestCents: z.int(),
    highestCents: z.int(),
    currentCents: z.int().nullable().meta({ description: "Null while none is in stock" }),
  })
  .nullable()
  .meta({ description: "Null when it had no such offer in the window" });
const historyResponse = z.object({
  points: z
    .array(
      z.object({
        at: z.iso.datetime(),
        newCents: z.int().nullable(),
        usedCents: z.int().nullable(),
      }),
    )
    .meta({
      description:
        "Oldest first; each holds from its date until the next. The best new and used price " +
        "in stock across all variants, null while there is none",
    }),
  new: priceSummary,
  used: priceSummary,
});

/** Product ids in the order of their slugs; unknown slugs are left out. */
async function idsOf(slugs: string[]) {
  const found = await Product.find({ slug: { $in: slugs } }, { slug: 1 }).lean();
  const idOf = new Map(found.map((p) => [p.slug, p._id]));
  return slugs.flatMap((slug) => idOf.get(slug) ?? []);
}

export const productsRouter = Router();

productsRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const query = req.query as unknown as z.infer<typeof listQuery>;
  // A search or a slug lookup runs first; the catalog read overlaps it (errors reach listProducts)
  if (query.q || query.slug.length) loadCatalog().catch(() => {});
  const body: z.infer<typeof listResponse> = query.slug.length
    ? await listProducts(query, req.locale, await idsOf(query.slug), query.slug.length)
    : await listProducts(
        query,
        req.locale,
        query.q ? (await searchProducts(query.q)).ids : undefined,
      );
  res.json(body);
});

productsRouter.get("/:slug", validate({ params: slugParams }), async (req, res) => {
  const body: z.infer<typeof detailResponse> | null = await openProduct(
    req.params.slug as string,
    req.locale,
  );
  if (!body) throw new HttpError(404, "not_found", "No such product");
  const viewer = await currentUser(req);
  if (viewer) {
    const product = await Product.findOne({ slug: body.slug }, { _id: 1 }).orFail().lean();
    await recordVisit(viewer.user._id, product._id);
  }
  res.json(body);
});

productsRouter.get("/:slug/price-history", validate({ params: slugParams }), async (req, res) => {
  const product = await Product.findOne(
    { slug: req.params.slug as string, status: "live" },
    { _id: 1 },
  ).lean();
  if (!product) throw new HttpError(404, "not_found", "No such product");
  const body: z.infer<typeof historyResponse> = await priceHistory(product._id);
  res.json(body);
});

export const productsPaths: ZodOpenApiPathsObject = {
  "/api/products": {
    get: {
      summary: "Live products, filtered, sorted and paged, with the counts of every filter",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "One page of products", content: json(listResponse) },
        "400": errorResponse("A filter is not valid"),
      },
    },
  },
  "/api/products/{slug}": {
    get: {
      summary:
        "Everything on a product's page; each call counts one view, and a signed-in one is kept in /api/visits",
      requestParams: { path: slugParams },
      responses: {
        "200": { description: "The product", content: json(detailResponse) },
        "404": errorResponse("No live product has this slug"),
      },
    },
  },
  "/api/products/{slug}/price-history": {
    get: {
      summary: `The product's best new and used prices over the last ${HISTORY_MONTHS} months`,
      requestParams: { path: slugParams },
      responses: {
        "200": { description: "Its price points", content: json(historyResponse) },
        "404": errorResponse("No live product has this slug"),
      },
    },
  },
};
