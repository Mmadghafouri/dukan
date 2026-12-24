import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { json } from "../auth/auth.routes.js";
import { listProducts, loadCatalog, NO_FILTERS } from "../catalog/product-list.js";
import { Product } from "../catalog/product.model.js";
import { productCard } from "../catalog/products.routes.js";
import { Variant } from "../catalog/variant.model.js";
import { CONDITIONS, GRADES, Offer } from "../stores/offer.model.js";
import { HomeContent, SECTIONS } from "./home.model.js";

const homeResponse = z.object({
  slides: z.array(
    z.object({
      title: z.string(),
      product: productCard,
      priceTags: z
        .array(
          z.object({
            priceCents: z.int(),
            condition: z.enum(CONDITIONS),
            grade: z.enum(GRADES).optional(),
          }),
        )
        .meta({
          description:
            "Up to 3 of one variant: its lowest price new, like new, good and fair, in that order",
        }),
    }),
  ),
  sections: z
    .array(
      z.object({
        type: z.enum(SECTIONS),
        category: z.string().optional().meta({ description: "Slug, for a category rail" }),
      }),
    )
    .meta({ description: "In the order of the page; product rails load from /api/products" }),
  flashDeals: z
    .object({ endsAt: z.iso.datetime(), products: z.array(productCard) })
    .nullable()
    .meta({ description: "Null once they have ended" }),
});

/** What the variant with the cheapest new offer in stock costs in each state it is sold in. */
async function priceTags(product: Types.ObjectId) {
  const variants = await Variant.find({ product }).distinct("_id");
  const offers = await Offer.find({
    variant: { $in: variants },
    paused: false,
    stock: { $gt: 0 },
  })
    .sort({ priceCents: 1, _id: 1 })
    .lean();
  const variant = (offers.find((offer) => offer.condition === "new") ?? offers[0])?.variant;
  const own = offers.filter((offer) => variant && offer.variant.equals(variant));
  return [undefined, ...GRADES]
    .flatMap((grade) => own.find((offer) => (offer.grade ?? undefined) === grade) ?? [])
    .slice(0, 3)
    .map(({ priceCents, condition, grade }) => ({
      priceCents,
      condition,
      grade: grade ?? undefined,
    }));
}

export const homeRouter = Router();

homeRouter.get("/", async (req, res) => {
  // The catalog read does not need the home content: start it now so the two overlap. Its error,
  // if any, reaches listProducts below; this copy only keeps a 404 from leaving it unhandled.
  loadCatalog().catch(() => {});
  const home = await HomeContent.findById("home").lean();
  if (!home) throw new HttpError(404, "not_found", "The home page has no content yet");
  const deals = home.flashDeals;
  const slides = home.slides.filter((slide) => slide.on !== false);

  const slideIds = slides.map((slide) => slide.product);
  const [slugs, slideList, dealList, tags] = await Promise.all([
    Product.find({ _id: { $in: slideIds } })
      .select("slug")
      .lean(),
    listProducts(NO_FILTERS, req.locale, slideIds),
    deals && deals.endsAt > new Date()
      ? listProducts({ ...NO_FILTERS, discount: "true" }, req.locale, deals.products)
      : null,
    Promise.all(slideIds.map(priceTags)),
  ]);
  const slugOf = new Map(slugs.map((p) => [String(p._id), p.slug]));

  const body: z.infer<typeof homeResponse> = {
    // A slide whose product is no longer live is left out.
    slides: slides.flatMap(({ title, product }, i) => {
      const card = slideList.products.find((p) => p.slug === slugOf.get(String(product)));
      return card
        ? [{ title: inLocale(title, req.locale), product: card, priceTags: tags[i]! }]
        : [];
    }),
    sections: home.sections
      .filter((section) => section.on !== false)
      .map(({ type, category }) => ({ type, category: category ?? undefined })),
    flashDeals:
      deals && dealList
        ? { endsAt: deals.endsAt.toISOString(), products: dealList.products }
        : null,
  };
  res.json(body);
});

export const homePaths: ZodOpenApiPathsObject = {
  "/api/home": {
    get: {
      summary: "The home page: hero slides, the order of the sections and the flash deals",
      responses: {
        "200": { description: "The content", content: json(homeResponse) },
        "404": errorResponse("Nothing is published yet"),
      },
    },
  },
};
