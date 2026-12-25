import request, { type Response } from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { Cart } from "./cart.model.js";

useTestDb();
const app = createApp();

let cookie = "";
let nova = ""; // iPhone 16 Pro, new, from TechHaus: $899
let bulb = ""; // Lumo bulb from Mobile Hub: $39
let usedNova = "";

/** The id of a product's offer from a store, by its seed price. */
async function offerOf(product: string, store: string, priceCents: number) {
  const { _id } = await Product.findOne({ slug: product }).orFail();
  const variants = await Variant.find({ product: _id }).distinct("_id");
  const storeId = (await Store.findOne({ slug: store }).orFail())._id;
  const offer = await Offer.findOne({ variant: { $in: variants }, store: storeId, priceCents });
  return String(offer!._id);
}

beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  nova = await offerOf("iphone-16-pro", "techhaus", 89900);
  bulb = await offerOf("xiaomi-smart-led-bulb-2-pack", "mobile-hub", 3900);
  usedNova = String(
    (await Offer.findOne({ condition: "used", grade: "like_new", priceCents: 72000 }).orFail())._id,
  );
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara", email: "sara@example.com", password: "correct horse battery" });
  const set = res.headers["set-cookie"] as unknown as string[];
  cookie = set.map((c) => c.split(";")[0]).join("; ");
});

beforeEach(async () => {
  await Cart.deleteMany({});
  await seedCatalog();
});

const get = () => request(app).get("/api/cart").set("Cookie", cookie);
const add = (offerId: string, quantity?: number) =>
  request(app).post("/api/cart/items").set("Cookie", cookie).send({ offerId, quantity });
const patch = (offerId: string, body: object) =>
  request(app).patch(`/api/cart/items/${offerId}`).set("Cookie", cookie).send(body);
const merge = (items: { offerId: string; quantity: number }[]) =>
  request(app).post("/api/cart/merge").set("Cookie", cookie).send({ items });
const lineOf = (res: Response, offerId: string) =>
  res.body.packages
    .flatMap((p: { items: { offerId: string }[] }) => p.items)
    .find((i: { offerId: string }) => i.offerId === offerId);

describe("POST /api/cart/preview", () => {
  const preview = (items: object[]) => request(app).post("/api/cart/preview").send({ items });

  it("shapes a guest's lines like the account cart without sign-in, and saves nothing", async () => {
    const res = await preview([
      { offerId: nova, quantity: 1, seenPriceCents: 89900 },
      { offerId: bulb, quantity: 2, seenPriceCents: 3500 },
      { offerId: usedNova, quantity: 1, seenPriceCents: 72000, savedForLater: true },
    ]);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ count: 3, itemsTotalCents: 89900 + 7800 });
    expect(res.body.packages).toHaveLength(2);
    expect(res.body.saved).toHaveLength(1);
    expect(lineOf(res, bulb).priceWasCents).toBe(3500);
    expect(lineOf(res, nova).priceWasCents).toBeUndefined();
    expect(await Cart.countDocuments()).toBe(0);
  });

  it("refuses a line without the price it was added at", async () => {
    expect((await preview([{ offerId: nova, quantity: 1 }])).status).toBe(400);
  });
});

describe("/api/cart", () => {
  it("is 401 without sign-in", async () => {
    expect((await request(app).get("/api/cart")).status).toBe(401);
    expect((await request(app).post("/api/cart/merge").send({ items: [] })).status).toBe(401);
  });

  it("starts empty", async () => {
    expect((await get()).body).toMatchObject({ packages: [], saved: [], count: 0, totalCents: 0 });
  });

  it("groups lines by store, with shipping per package", async () => {
    await add(nova);
    await add(usedNova);
    const res = await add(bulb, 2);
    expect(res.status).toBe(200);
    expect(res.body.packages.map((p: { store: { slug: string } }) => p.store.slug)).toEqual([
      "techhaus",
      "dukan",
      "mobile-hub",
    ]);
    const [, , hub] = res.body.packages;
    // $78 of bulbs ship free; a $39 package pays $4.99.
    expect(hub).toMatchObject({ itemsTotalCents: 7800, shippingCents: 0, totalCents: 7800 });
    expect(res.body).toMatchObject({ count: 4, itemsTotalCents: 89900 + 72000 + 7800 });
    expect(lineOf(res, nova)).toMatchObject({
      title: "iPhone 16 Pro",
      condition: "new",
      quantity: 1,
      available: true,
      stockShort: false,
      options: expect.arrayContaining([expect.objectContaining({ value: expect.any(String) })]),
    });
    expect(lineOf(res, usedNova)).toMatchObject({ condition: "used", grade: "like_new" });

    const one = await patch(bulb, { quantity: 1 });
    expect(one.body.packages[2]).toMatchObject({ itemsTotalCents: 3900, shippingCents: 499 });
  });

  it("ships free from exactly $50", async () => {
    await Offer.updateOne({ _id: bulb }, { priceCents: 2500 });
    expect((await add(bulb, 2)).body.packages[0].shippingCents).toBe(0);
    await Offer.updateOne({ _id: bulb }, { priceCents: 2499 });
    expect((await patch(bulb, { quantity: 2 })).body.packages[0].shippingCents).toBe(499);
  });

  it("caps quantities by stock", async () => {
    await Offer.updateOne({ _id: nova }, { stock: 3 });
    expect(lineOf(await add(nova, 5), nova).quantity).toBe(3);
    expect(lineOf(await add(nova), nova).quantity).toBe(3);
    expect(lineOf(await patch(nova, { quantity: 2 }), nova).quantity).toBe(2);
    expect(lineOf(await patch(nova, { quantity: 9 }), nova).quantity).toBe(3);
  });

  it("flags price and stock changes since adding", async () => {
    await add(nova, 2);
    await Offer.updateOne({ _id: nova }, { priceCents: 85000, stock: 1 });
    let line = lineOf(await get(), nova);
    expect(line).toMatchObject({ priceCents: 85000, priceWasCents: 89900, stockShort: true });

    // Changing the line accepts the new price and stock.
    line = lineOf(await patch(nova, { quantity: 1 }), nova);
    expect(line).toMatchObject({ quantity: 1, stockShort: false });
    expect(line).not.toHaveProperty("priceWasCents");

    await Offer.updateOne({ _id: nova }, { stock: 0 });
    const res = await get();
    expect(lineOf(res, nova)).toMatchObject({ available: false, stockShort: false });
    // Still listed, but out of the totals and the badge alike
    expect(res.body).toMatchObject({ itemsTotalCents: 0, shippingCents: 0, count: 0 });
  });

  it("refuses offers that are not for sale", async () => {
    await Offer.updateOne({ _id: nova }, { paused: true });
    expect((await add(nova)).body.error.code).toBe("sold_out");
    expect((await add("0123456789abcdef01234567")).status).toBe(404);
    expect((await add("not-an-id")).status).toBe(400);
    expect((await patch(bulb, { quantity: 1 })).status).toBe(404);
    expect((await patch(bulb, {})).status).toBe(400);
  });

  it("saves for later, moves back and removes", async () => {
    await add(nova);
    await add(bulb);
    let res = await patch(nova, { savedForLater: true });
    expect(res.body.saved.map((l: { offerId: string }) => l.offerId)).toEqual([nova]);
    expect(res.body).toMatchObject({ count: 1, itemsTotalCents: 3900 });

    res = await patch(nova, { savedForLater: false });
    expect(res.body).toMatchObject({ saved: [], count: 2 });

    res = await request(app).delete(`/api/cart/items/${nova}`).set("Cookie", cookie);
    expect(res.body.count).toBe(1);
    expect(lineOf(res, nova)).toBeUndefined();
  });
});

describe("POST /api/cart/merge", () => {
  it("adds guest lines to the account cart, merging duplicates", async () => {
    await add(nova);
    const res = await merge([
      { offerId: nova, quantity: 2 },
      { offerId: bulb, quantity: 1 },
      { offerId: bulb, quantity: 1 },
    ]);
    expect(res.status).toBe(200);
    expect(lineOf(res, nova).quantity).toBe(3);
    expect(lineOf(res, bulb).quantity).toBe(2);
    expect(res.body.count).toBe(5);
  });

  it("caps by stock and skips offers no longer for sale", async () => {
    await Offer.updateOne({ _id: nova }, { stock: 2 });
    await Offer.updateOne({ _id: usedNova }, { stock: 0 });
    await add(nova);
    const res = await merge([
      { offerId: nova, quantity: 5 },
      { offerId: usedNova, quantity: 1 },
      { offerId: "0123456789abcdef01234567", quantity: 1 },
    ]);
    expect(res.status).toBe(200);
    expect(lineOf(res, nova).quantity).toBe(2);
    expect(res.body.count).toBe(2);
  });

  it("moves a saved line back into the cart", async () => {
    await add(bulb);
    await patch(bulb, { savedForLater: true });
    const res = await merge([{ offerId: bulb, quantity: 1 }]);
    expect(res.body).toMatchObject({ saved: [], count: 2 });
  });
});
