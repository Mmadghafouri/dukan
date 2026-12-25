import type { Express } from "express";
import { Types } from "mongoose";
import request from "supertest";
import { Product } from "../modules/catalog/product.model.js";
import { Variant } from "../modules/catalog/variant.model.js";
import { Order, Package } from "../modules/orders/order.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";

/** Signs up a new account; returns its cookie and id. */
export async function signUp(app: Express, email: string, name = "Sara Karimi") {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name, email, password: "correct horse battery" });
  return {
    cookie: (res.headers["set-cookie"] as unknown as string[])
      .map((c) => c.split(";")[0])
      .join("; "),
    id: res.body.user.id as string,
  };
}

/** The seeded store's in-stock offers of a seeded product, best first. */
export async function offersOf(productSlug: string, storeSlug: string) {
  const product = await Product.findOne({ slug: productSlug }).orFail();
  const store = await Store.findOne({ slug: storeSlug }).orFail();
  const variants = await Variant.find({ product: product._id }).distinct("_id");
  return Offer.find({ store: store._id, variant: { $in: variants } }).sort({ priceCents: 1 });
}

let n = 20000;

/** A one-package order of these offers, delivered unless `delivered` is false. */
export async function makePackage(
  user: string,
  productSlug: string,
  offers: InstanceType<typeof Offer>[],
  delivered = true,
) {
  const store = await Store.findById(offers[0]!.store).orFail();
  const order = await Order.create({
    number: `SA-${++n}`,
    user,
    itemsTotalCents: 0,
    shippingCents: 0,
    totalCents: 0,
    walletCents: 0,
    cardCents: 0,
  });
  return Package.create({
    order: order._id,
    user,
    store: store._id,
    storeSnapshot: { name: store.name, slug: store.slug, isPlatform: store.isPlatform },
    items: offers.map((offer) => ({
      offer: offer._id,
      productSlug,
      title: "iPhone 16 Pro",
      options: [{ label: "Storage", value: "256 GB" }],
      condition: offer.condition,
      grade: offer.grade,
      priceCents: offer.priceCents,
      quantity: 1,
    })),
    itemsTotalCents: 0,
    shippingCents: 0,
    discountShareCents: 0,
    commissionPercent: 5,
    commissionCents: 0,
    status: delivered ? "delivered" : "sending",
    ...(delivered && { deliveredAt: new Date() }),
  });
}

export const blobUrl = (user: string, name = "a") =>
  `https://abc123.public.blob.vercel-storage.com/uploads/${user}/${name}.jpg`;

export const objectId = () => String(new Types.ObjectId());
