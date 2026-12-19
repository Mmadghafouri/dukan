import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { CONDITIONS } from "../stores/offer.model.js";
import { CONDITION_FILTERS, listProducts, SORTS } from "./product-list.js";
import { FIELD_KINDS } from "./product-type.model.js";

/** A filter that takes several values: ?brand=nova&brand=orra. One value arrives as a string. */
const many = <T extends z.ZodType<string>>(value: T) =>
  z.preprocess((v) => (typeof v === "string" ? [v] : v), z.array(value).default([]));
const cents = z.coerce.number().int().min(0).optional();

const listQuery = z.object({
  category: z.string().optional().meta({ description: "Slug; includes the categories below it" }),
  brand: many(z.string()).meta({ description: "Brand slugs, any of them" }),
  store: many(z.string()).meta({ description: "Store slugs, any of them" }),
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
const option = z.object({ value: z.string(), label: z.string(), count });
const range = z.object({ min: z.number(), max: z.number() });

const listResponse = z.object({
  products: z.array(
    z
      .object({
        slug: z.string(),
        title: z.string(),
        brand: z.string(),
        image: z.string().optional(),
        rating: z.number(),
        ratingCount: z.int(),
        offer: z
          .object({
            priceCents: z.int(),
            compareAtCents: z.int().optional(),
            condition: z.enum(CONDITIONS),
            inStock: z.boolean(),
            store: z.string(),
          })
          .optional()
          .meta({ description: "The best offer that passes the filters, a new one if there is" }),
        usedFromCents: z.int().optional(),
        sellerCount: z.int().meta({ description: "Stores with a matching offer in stock" }),
      })
      .meta({ id: "ProductCard" }),
  ),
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

export const productsRouter = Router();

productsRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const query = req.query as unknown as z.infer<typeof listQuery>;
  const body: z.infer<typeof listResponse> = await listProducts(query, req.locale);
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
};
