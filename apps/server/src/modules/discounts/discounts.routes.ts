import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { inLocale } from "../../lib/translated.js";
import { json } from "../auth/auth.routes.js";
import { stateOf } from "../admin/discounts.routes.js";
import { Category } from "../catalog/category.model.js";
import { Product } from "../catalog/product.model.js";
import { Store } from "../stores/store.model.js";
import { Discount, DISCOUNT_KINDS, DISCOUNT_SCOPES } from "./discount.model.js";

/** The Deals banner shows up to this many codes. */
const MAX_FEATURED = 5;

const featuredCode = z
  .object({
    code: z.string(),
    kind: z.enum(DISCOUNT_KINDS),
    percent: z.int().optional(),
    maxCents: z.int().optional().meta({ description: "Percent codes: the most it takes off" }),
    amountCents: z.int().optional().meta({ description: "Fixed codes: the amount off" }),
    minTotalCents: z.int().meta({ description: "The item total it needs; 0 for none" }),
    firstOrderOnly: z.boolean(),
    endsAt: z.iso.datetime().optional(),
    scope: z.object({
      kind: z.enum(DISCOUNT_SCOPES),
      name: z.string().optional().meta({ description: "The category, product or store" }),
    }),
  })
  .meta({ id: "FeaturedCode" });
const featuredResponse = z.object({ codes: z.array(featuredCode) });

export const discountsRouter = Router();

discountsRouter.get("/featured", async (req, res) => {
  const now = new Date();
  const codes = (await Discount.find({ showOnDeals: true, active: true }).lean())
    .filter((c) => stateOf(c, now) === "active")
    // Ending soonest first; codes with no end last
    .sort(
      (a, b) =>
        (a.endsAt?.getTime() ?? Infinity) - (b.endsAt?.getTime() ?? Infinity) ||
        a.code.localeCompare(b.code),
    )
    .slice(0, MAX_FEATURED);

  const ids = (kind: string) => codes.filter((c) => c.scope?.kind === kind).map((c) => c.scope!.id);
  const [categories, products, stores] = await Promise.all([
    Category.find({ _id: { $in: ids("category") } }, { name: 1 }).lean(),
    Product.find({ _id: { $in: ids("product") } }, { title: 1 }).lean(),
    Store.find({ _id: { $in: ids("store") } }, { name: 1 }).lean(),
  ]);
  const same = (id: unknown) => (x: { _id: unknown }) => String(x._id) === String(id);
  const nameOf = (kind: string, id: unknown) => {
    if (kind === "category") return inLocale(categories.find(same(id))?.name ?? {}, req.locale);
    if (kind === "product") return inLocale(products.find(same(id))?.title ?? {}, req.locale);
    if (kind === "store") return stores.find(same(id))?.name;
    return undefined;
  };

  const body: z.infer<typeof featuredResponse> = {
    codes: codes.map((c) => ({
      code: c.code,
      kind: c.kind,
      percent: c.percent ?? undefined,
      maxCents: c.maxCents ?? undefined,
      amountCents: c.amountCents ?? undefined,
      minTotalCents: c.minTotalCents,
      firstOrderOnly: c.firstOrderOnly,
      endsAt: c.endsAt?.toISOString(),
      scope: {
        kind: c.scope?.kind ?? "cart",
        name:
          (c.scope?.kind ?? "cart") === "cart" ? undefined : nameOf(c.scope!.kind!, c.scope!.id),
      },
    })),
  };
  res.json(body);
});

export const discountsPaths: ZodOpenApiPathsObject = {
  "/api/discounts/featured": {
    get: {
      summary: `Up to ${MAX_FEATURED} codes an admin chose to show on Deals that work now, ending soonest first`,
      responses: { "200": { description: "The codes", content: json(featuredResponse) } },
    },
  },
};
