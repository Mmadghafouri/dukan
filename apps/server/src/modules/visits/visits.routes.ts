import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { listProducts, NO_FILTERS } from "../catalog/product-list.js";
import { Product } from "../catalog/product.model.js";
import { productCard } from "../catalog/products.routes.js";
import { MAX_VISITS, Visit } from "./visits.js";

const productParams = z.object({ product: z.string().meta({ description: "Its slug" }) });
const visits = z.object({
  visits: z
    .array(z.object({ product: productCard, viewedAt: z.iso.datetime() }))
    .meta({ description: "Newest first; products no longer live are left out" }),
});

export const visitsRouter = Router();
visitsRouter.use(requireAuth);

visitsRouter.get("/", async (req, res) => {
  const docs = await Visit.find({ user: req.user!._id }).sort({ viewedAt: -1, _id: -1 }).lean();
  const ids = docs.map((v) => v.product);
  const [{ products }, slugs] = await Promise.all([
    listProducts(NO_FILTERS, req.locale, ids, MAX_VISITS),
    Product.find({ _id: { $in: ids } }, { slug: 1 }).lean(),
  ]);
  const viewedAt = new Map(
    slugs.map((p) => [p.slug, docs.find((v) => v.product.equals(p._id))!.viewedAt]),
  );
  const body: z.infer<typeof visits> = {
    visits: products.map((card) => ({
      product: card,
      viewedAt: viewedAt.get(card.slug)!.toISOString(),
    })),
  };
  res.json(body);
});

visitsRouter.delete("/", async (req, res) => {
  await Visit.deleteMany({ user: req.user!._id });
  res.status(204).end();
});

visitsRouter.delete("/:product", validate({ params: productParams }), async (req, res) => {
  const product = await Product.findOne({ slug: req.params.product }, { _id: 1 }).lean();
  if (product) await Visit.deleteOne({ user: req.user!._id, product: product._id });
  res.status(204).end();
});

const signIn = errorResponse("Not signed in");

export const visitsPaths: ZodOpenApiPathsObject = {
  "/api/visits": {
    get: {
      summary: "Products the user opened in the last 30 days, at most 50, one per product",
      description: "Each signed-in GET /api/products/{slug} records one.",
      responses: { "200": { description: "The visits", content: json(visits) }, "401": signIn },
    },
    delete: {
      summary: "Clear all visits",
      responses: { "204": { description: "Cleared" }, "401": signIn },
    },
  },
  "/api/visits/{product}": {
    delete: {
      summary: "Clear one product from the visits",
      requestParams: { path: productParams },
      responses: { "204": { description: "Cleared" }, "401": signIn },
    },
  },
};
