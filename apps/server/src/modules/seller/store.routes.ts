import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Category } from "../catalog/category.model.js";
import { Product } from "../catalog/product.model.js";
import { Package } from "../orders/order.model.js";
import { Offer } from "../stores/offer.model.js";
import {
  COUNTRIES,
  MAX_STORE_CATEGORIES,
  SHIPS_WITHIN_DAYS,
  type StoreDoc,
} from "../stores/store.model.js";
import { blobPhoto, checkOwnPhotos } from "../uploads/uploads.routes.js";
import type { Locale } from "../users/user.model.js";
import { Wallet } from "../wallets/wallet.model.js";
import { countWaiting } from "./questions.routes.js";
import { requireStore, storeErrors, storeOf } from "./seller.js";

const shipsWithin = z.union(SHIPS_WITHIN_DAYS.map((d) => z.literal(d)));

const storeProfile = z
  .object({
    slug: z
      .string()
      .meta({ description: "The storefront's address, made from the name the store opened with" }),
    name: z.string(),
    logo: z.string().optional(),
    description: z.string().optional().meta({ description: "In the reader's language" }),
    email: z.string().optional(),
    phone: z.string().optional(),
    country: z.enum(COUNTRIES).optional(),
    city: z.string().optional(),
    shipsWithinDays: shipsWithin,
    categories: z.array(z.string()).meta({ description: "Category slugs" }),
    startedAt: z.iso.datetime(),
    rating: z.number(),
    ratingCount: z.int(),
    happyPercent: z.number(),
    menu: z
      .object({
        offers: z.int(),
        pendingProducts: z.int(),
        toHandle: z.int().meta({ description: "Paid and Checking packages" }),
        availableCents: z.int(),
        waitingQuestions: z.int(),
      })
      .meta({ description: "The side menu's counts" }),
  })
  .meta({ id: "SellerStore" });

const editBody = z
  .object({
    logo: blobPhoto,
    name: z.string().trim().min(3, "3 to 40 characters").max(40, "3 to 40 characters"),
    description: z.string().trim().min(20, "20 to 160 characters").max(160, "20 to 160 characters"),
    email: z.email("Enter a contact email"),
    phone: z
      .string()
      .trim()
      .refine((p) => p.replace(/\D/g, "").length >= 10, "At least 10 digits"),
    country: z.enum(COUNTRIES),
    city: z.string().trim().min(2, "Enter your city").max(60),
    shipsWithinDays: shipsWithin,
    categories: z
      .array(z.string().trim().min(1).max(60))
      .min(1, "Pick at least one main category")
      .max(MAX_STORE_CATEGORIES, `Pick up to ${MAX_STORE_CATEGORIES} categories`)
      .meta({ description: "Category slugs" }),
  })
  .partial()
  .meta({ description: "Only the fields to change" });

async function profile(store: StoreDoc, sellerId: StoreDoc["owner"], locale: Locale) {
  const [categories, offers, pendingProducts, toHandle, wallet, waiting] = await Promise.all([
    Category.find({ _id: { $in: store.categories } }, { slug: 1 }).lean(),
    Offer.countDocuments({ store: store._id }),
    Product.countDocuments({ createdBy: sellerId, status: "pending" }),
    Package.countDocuments({ store: store._id, status: { $in: ["paid", "checking"] } }),
    Wallet.findOne({ kind: "seller", owner: store._id }, { availableCents: 1 }).lean(),
    countWaiting(store),
  ]);
  const body: z.infer<typeof storeProfile> = {
    slug: store.slug!,
    name: store.name,
    logo: store.logo ?? undefined,
    description: store.description ? inLocale(store.description, locale) : undefined,
    email: store.email ?? undefined,
    phone: store.phone ?? undefined,
    country: store.country ?? undefined,
    city: store.city ?? undefined,
    shipsWithinDays: (store.shipsWithinDays ?? 1) as 1 | 2 | 3,
    categories: categories.map((c) => c.slug),
    startedAt: store.startedAt.toISOString(),
    rating: store.rating,
    ratingCount: store.ratingCount,
    happyPercent: store.happyPercent,
    menu: {
      offers,
      pendingProducts,
      toHandle,
      availableCents: wallet?.availableCents ?? 0,
      waitingQuestions: waiting,
    },
  };
  return body;
}

export const sellerStoreRouter = Router();

sellerStoreRouter.get("/", ...requireStore, async (req, res) => {
  res.json(await profile(storeOf(res), req.user!._id, req.locale));
});

sellerStoreRouter.patch("/", ...requireStore, validate({ body: editBody }), async (req, res) => {
  const { description, categories, logo, ...rest } = req.body as z.infer<typeof editBody>;
  const store = storeOf(res);
  if (logo) {
    checkOwnPhotos(req.user!.id, [logo]);
    store.logo = logo;
  }
  if (categories) {
    const slugs = [...new Set(categories)];
    const ids = await Category.find({ slug: { $in: slugs } }).distinct("_id");
    if (ids.length !== slugs.length) {
      throw new HttpError(400, "invalid_input", "Some fields are not valid", {
        categories: "Pick categories from the list",
      });
    }
    store.categories = ids;
  }
  // Written in the panel's language; the save hook translates it into the other three.
  if (description) store.description = { [req.locale]: description, source: req.locale } as never;
  store.set(rest);
  await store.save();
  res.json(await profile(store, req.user!._id, req.locale));
});

export const sellerStorePaths: ZodOpenApiPathsObject = {
  "/api/seller/store": {
    get: {
      summary: "The seller's store profile, with the side menu's counts",
      responses: {
        "200": { description: "The store", content: json(storeProfile) },
        ...storeErrors,
      },
    },
    patch: {
      summary:
        "Edits the store profile; the description is translated on save and the storefront address stays",
      requestBody: { content: json(editBody) },
      responses: {
        "200": { description: "The saved store", content: json(storeProfile) },
        "400": errorResponse("Invalid input, unknown categories or a logo that is not an upload"),
        ...storeErrors,
      },
    },
  },
};
