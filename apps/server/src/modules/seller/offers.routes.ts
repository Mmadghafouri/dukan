import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Brand } from "../catalog/brand.model.js";
import { bestPrices, recordPrices } from "../catalog/price-history.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { List } from "../lists/list.model.js";
import { notify } from "../notifications/notify.js";
import { CONDITIONS, GRADES, Offer, type OfferDoc } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { blobPhoto, checkOwnPhotos } from "../uploads/uploads.routes.js";
import { User, type Locale } from "../users/user.model.js";
import { variantNamer } from "./catalog.js";
import { requireStore, storeErrors, storeOf } from "./seller.js";

const SEARCH_LIMIT = 20;
const objectId = (what: string) => z.string().regex(/^[0-9a-f]{24}$/, `Not a ${what} id`);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const offerFields = {
  priceCents: z.int().min(1, "Enter a price").max(10_000_000, "Up to $100,000"),
  compareAtCents: z.int().max(10_000_000).nullable(),
  stock: z.int().min(0).max(10_000),
  handlingDays: z.int().min(1, "1 to 30 days").max(30, "1 to 30 days"),
  warrantyMonths: z.int().min(0).max(36),
  condition: z.enum(CONDITIONS),
  grade: z.enum(GRADES),
  note: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .meta({ description: "Used offers only; translated on save" }),
  photos: z.array(blobPhoto).max(8).meta({ description: "Used offers only: the seller's own" }),
};

const addBody = z.object({
  variant: objectId("variant"),
  condition: offerFields.condition,
  grade: offerFields.grade.optional(),
  priceCents: offerFields.priceCents,
  compareAtCents: offerFields.compareAtCents.optional(),
  stock: offerFields.stock,
  handlingDays: offerFields.handlingDays,
  warrantyMonths: offerFields.warrantyMonths.default(0),
  note: offerFields.note.optional(),
  photos: offerFields.photos.default([]),
});

const editBody = z
  .object({
    condition: offerFields.condition,
    grade: offerFields.grade,
    priceCents: offerFields.priceCents,
    compareAtCents: offerFields.compareAtCents,
    stock: offerFields.stock,
    handlingDays: offerFields.handlingDays,
    warrantyMonths: offerFields.warrantyMonths,
    note: offerFields.note,
    photos: offerFields.photos,
    paused: z.boolean(),
  })
  .partial();

const searchQuery = z.object({
  q: z.string().trim().min(2, "At least 2 characters").max(100).meta({
    description: "A product name in any language, a brand, or a barcode",
  }),
});

const offerView = z
  .object({
    id: z.string(),
    product: z.object({ slug: z.string(), title: z.string(), image: z.string().optional() }),
    variant: z.object({ id: z.string(), name: z.string() }),
    condition: z.enum(CONDITIONS),
    grade: z.enum(GRADES).optional(),
    priceCents: z.int(),
    compareAtCents: z.int().optional(),
    stock: z.int(),
    handlingDays: z.int(),
    warrantyMonths: z.int(),
    note: z.string().optional(),
    photos: z.array(z.string()),
    state: z.enum(["active", "paused", "out_of_stock"]),
    bestOther: z.object({ priceCents: z.int(), store: z.string() }).optional().meta({
      description:
        "The cheapest offer on sale from another store, same version and condition; none when the store is the only seller",
    }),
  })
  .meta({ id: "SellerOffer" });

const searchResponse = z.object({
  products: z.array(
    z.object({
      slug: z.string(),
      title: z.string(),
      brand: z.string(),
      image: z.string().optional(),
      variants: z.array(
        z.object({
          id: z.string(),
          name: z.string().meta({ description: "Empty for a product with nothing to pick" }),
          barcode: z.string().optional(),
          sellers: z.int().meta({ description: "Stores with an offer on sale" }),
          bestCents: z.int().optional().meta({ description: "The best new price on sale" }),
          mine: z
            .array(z.object({ condition: z.enum(CONDITIONS), grade: z.enum(GRADES).optional() }))
            .meta({ description: "The store's offers on it already" }),
        }),
      ),
    }),
  ),
});

/**
 * The cheapest offer on sale (not paused, in stock) per version and condition, and the stores
 * selling each version, leaving out one store when given.
 */
async function onSale(variants: Types.ObjectId[], except?: Types.ObjectId) {
  const groups = await Offer.aggregate<{
    _id: { variant: Types.ObjectId; condition: (typeof CONDITIONS)[number] };
    priceCents: number;
    store: Types.ObjectId;
    stores: Types.ObjectId[];
  }>([
    {
      $match: {
        variant: { $in: variants },
        paused: false,
        stock: { $gt: 0 },
        ...(except && { store: { $ne: except } }),
      },
    },
    { $sort: { priceCents: 1 } },
    {
      $group: {
        _id: { variant: "$variant", condition: "$condition" },
        priceCents: { $first: "$priceCents" },
        store: { $first: "$store" },
        stores: { $addToSet: "$store" },
      },
    },
  ]);
  const names = await Store.find({ _id: { $in: groups.map((g) => g.store) } }, { name: 1 }).lean();
  const best = (variant: Types.ObjectId, condition: string) => {
    const g = groups.find((g) => g._id.variant.equals(variant) && g._id.condition === condition);
    return g && { priceCents: g.priceCents, store: names.find((n) => n._id.equals(g.store))!.name };
  };
  const sellers = (variant: Types.ObjectId) =>
    new Set(
      groups.filter((g) => g._id.variant.equals(variant)).flatMap((g) => g.stores.map(String)),
    ).size;
  return { best, sellers };
}

/** The store's offers as the Offers page lists them. */
async function offerViews(offers: OfferDoc[], locale: Locale) {
  const variants = await Variant.find({ _id: { $in: offers.map((o) => o.variant) } }).lean();
  const sale = await onSale(
    variants.map((v) => v._id),
    offers[0]?.store,
  );
  const products = await Product.find({ _id: { $in: variants.map((v) => v.product) } }).lean();
  const name = await variantNamer(products, locale);
  return offers.flatMap((o): z.infer<typeof offerView>[] => {
    const variant = variants.find((v) => v._id.equals(o.variant));
    const product = variant && products.find((p) => p._id.equals(variant.product));
    if (!variant || !product) return [];
    return [
      {
        id: String(o._id),
        product: {
          slug: product.slug,
          title: inLocale(product.title, locale),
          image: variant.image ?? product.images[0],
        },
        variant: { id: String(variant._id), name: name(product, variant.axes) },
        condition: o.condition,
        grade: o.grade ?? undefined,
        priceCents: o.priceCents,
        compareAtCents: o.compareAtCents ?? undefined,
        stock: o.stock,
        handlingDays: o.handlingDays,
        warrantyMonths: o.warrantyMonths,
        note: o.note ? inLocale(o.note, locale) : undefined,
        photos: o.photos,
        state: o.paused ? "paused" : o.stock > 0 ? "active" : "out_of_stock",
        bestOther: sale.best(o.variant, o.condition),
      },
    ];
  });
}

/** A new offer's or an edit's condition rules: used needs a grade; only used has photos and a note. */
function checkCondition(offer: Pick<OfferDoc, "condition" | "grade" | "photos" | "note">) {
  if (offer.condition === "used" && !offer.grade) {
    throw new HttpError(400, "invalid_input", "Some fields are not valid", {
      grade: "Pick a grade for a used offer",
    });
  }
  if (offer.condition === "new") {
    offer.grade = undefined;
    offer.photos = [];
    offer.note = undefined;
  }
}

/** One offer per version, condition and grade in a store. */
async function checkUnique(offer: OfferDoc) {
  const clash = await Offer.exists({
    _id: { $ne: offer._id },
    store: offer.store,
    variant: offer.variant,
    condition: offer.condition,
    ...(offer.grade && { grade: offer.grade }),
  });
  if (clash) {
    throw new HttpError(409, "offer_exists", "You already sell this version in this condition");
  }
}

function checkCompareAt(priceCents: number, compareAtCents?: number | null) {
  if (compareAtCents != null && compareAtCents <= priceCents) {
    throw new HttpError(400, "invalid_input", "Some fields are not valid", {
      compareAtCents: "The was-price must be above the price",
    });
  }
}

/**
 * Tells the people who saved the product in a list that its best new or used price went down
 * (PRD, Price drops on list items), each in their own language.
 */
async function alertPriceDrop(
  product: Types.ObjectId,
  before: Awaited<ReturnType<typeof bestPrices>>,
) {
  const after = await bestPrices(product);
  const dropped = (key: "newCents" | "usedCents") =>
    before[key] !== null && after[key] !== null && after[key] < before[key];
  const key = dropped("newCents") ? "newCents" : dropped("usedCents") ? "usedCents" : null;
  if (!key) return;
  const doc = await Product.findById(product, { slug: 1, title: 1 }).orFail().lean();
  const users = await List.find({ "items.product": product }).distinct("user");
  for (const user of await User.find({ _id: { $in: users } }, { locale: 1 }).lean()) {
    await notify(user._id, "price_drop", {
      product: doc.slug,
      item: inLocale(doc.title, user.locale ?? "en"),
      condition: key === "newCents" ? "new" : "used",
      fromCents: before[key]!,
      toCents: after[key]!,
    });
  }
}

export const sellerOffersRouter = Router();

sellerOffersRouter.get("/", ...requireStore, async (req, res) => {
  const offers = await Offer.find({ store: storeOf(res)._id }).sort({ updatedAt: -1 });
  res.json({ offers: await offerViews(offers, req.locale) });
});

sellerOffersRouter.get(
  "/catalog",
  ...requireStore,
  validate({ query: searchQuery }),
  async (req, res) => {
    const { q } = req.query as unknown as z.infer<typeof searchQuery>;
    const words = new RegExp(escape(q), "i");
    const [brands, barcoded] = await Promise.all([
      Brand.find({ name: words }).distinct("_id"),
      Variant.find({ barcode: q }).distinct("product"),
    ]);
    const products = await Product.find({
      status: "live",
      $or: [
        { _id: { $in: barcoded } },
        { brand: { $in: brands } },
        ...(["en", "fa", "ar", "ckb"] as const).map((l) => ({ [`title.${l}`]: words })),
      ],
    })
      .limit(SEARCH_LIMIT)
      .lean();
    const [variants, brandNames, mine] = await Promise.all([
      Variant.find({ product: { $in: products.map((p) => p._id) } })
        .sort({ _id: 1 })
        .lean(),
      Brand.find({ _id: { $in: products.map((p) => p.brand) } }, { name: 1 }).lean(),
      Offer.find({ store: storeOf(res)._id }, { variant: 1, condition: 1, grade: 1 }).lean(),
    ]);
    const name = await variantNamer(products, req.locale);
    const sale = await onSale(variants.map((v) => v._id));
    const body: z.infer<typeof searchResponse> = {
      products: products.map((p) => ({
        slug: p.slug,
        title: inLocale(p.title, req.locale),
        brand: brandNames.find((b) => b._id.equals(p.brand))?.name ?? "",
        image: p.images[0],
        variants: variants
          .filter((v) => v.product.equals(p._id))
          .map((v) => ({
            id: String(v._id),
            name: name(p, v.axes),
            barcode: v.barcode ?? undefined,
            sellers: sale.sellers(v._id),
            bestCents: sale.best(v._id, "new")?.priceCents,
            mine: mine
              .filter((o) => o.variant.equals(v._id))
              .map((o) => ({ condition: o.condition, grade: o.grade ?? undefined })),
          })),
      })),
    };
    res.json(body);
  },
);

sellerOffersRouter.post("/", ...requireStore, validate({ body: addBody }), async (req, res) => {
  const input = req.body as z.infer<typeof addBody>;
  const store = storeOf(res);
  checkOwnPhotos(req.user!.id, input.photos);
  checkCompareAt(input.priceCents, input.compareAtCents);
  const variant = await Variant.findById(input.variant).lean();
  const live = variant && (await Product.exists({ _id: variant.product, status: "live" }));
  if (!live) throw new HttpError(404, "not_found", "No such product version for sale");

  const offer = new Offer({
    ...input,
    store: store._id,
    variant: variant._id,
    note: input.note && { [req.locale]: input.note, source: req.locale },
  });
  checkCondition(offer);
  await checkUnique(offer);
  await offer.save();
  await recordPrices([offer._id]);
  res.status(201).json((await offerViews([offer], req.locale))[0]);
});

sellerOffersRouter.patch(
  "/:id",
  ...requireStore,
  validate({ params: z.object({ id: objectId("offer") }), body: editBody }),
  async (req, res) => {
    const input = req.body as z.infer<typeof editBody>;
    const offer = await Offer.findOne({ _id: req.params.id, store: storeOf(res)._id });
    if (!offer) throw new HttpError(404, "not_found", "No such offer in your store");
    if (input.photos) checkOwnPhotos(req.user!.id, input.photos);
    const { note, ...rest } = input;
    offer.set(rest);
    if (note !== undefined) offer.note = { [req.locale]: note, source: req.locale } as never;
    checkCondition(offer);
    checkCompareAt(offer.priceCents, offer.compareAtCents);
    await checkUnique(offer);

    const variant = await Variant.findById(offer.variant, { product: 1 }).orFail().lean();
    const before = await bestPrices(variant.product);
    await offer.save();
    await recordPrices([offer._id]);
    await alertPriceDrop(variant.product, before);
    res.json((await offerViews([offer], req.locale))[0]);
  },
);

export const sellerOffersPaths: ZodOpenApiPathsObject = {
  "/api/seller/offers": {
    get: {
      summary: "The store's offers, last changed first",
      responses: {
        "200": {
          description: "Its offers",
          content: json(z.object({ offers: z.array(offerView) })),
        },
        ...storeErrors,
      },
    },
    post: {
      summary: "Adds an offer to a live product's version; a note is translated on save",
      requestBody: { content: json(addBody) },
      responses: {
        "201": { description: "The new offer", content: json(offerView) },
        "400": errorResponse("A field is not valid"),
        ...storeErrors,
        "409": errorResponse("The store already sells it in this condition (offer_exists)"),
      },
    },
  },
  "/api/seller/offers/catalog": {
    get: {
      summary: "Searches live products by name, brand or barcode, to add an offer",
      requestParams: { query: searchQuery },
      responses: {
        "200": {
          description: "Up to 20 products with their versions",
          content: json(searchResponse),
        },
        "400": errorResponse("The search is too short"),
        ...storeErrors,
      },
    },
  },
  "/api/seller/offers/{id}": {
    patch: {
      summary:
        "Edits an offer: price, stock, condition, handling time, warranty, note, photos or pause. A lower best price alerts list savers",
      requestParams: { path: z.object({ id: objectId("offer") }) },
      requestBody: { content: json(editBody) },
      responses: {
        "200": { description: "The offer as it is now", content: json(offerView) },
        "400": errorResponse("A field is not valid"),
        ...storeErrors,
        "409": errorResponse("Another offer of the store has this condition (offer_exists)"),
      },
    },
  },
};
