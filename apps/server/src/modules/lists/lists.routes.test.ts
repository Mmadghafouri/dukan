import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { signUp } from "../../test/engagement.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Offer } from "../stores/offer.model.js";

useTestDb();
const app = createApp();
const NOVA = "iphone-16-pro";
const BULB = "xiaomi-smart-led-bulb-2-pack";

let sara: Awaited<ReturnType<typeof signUp>>;
let ali: Awaited<ReturnType<typeof signUp>>;
beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  sara = await signUp(app, "sara@example.com", "Sara Karimi");
  ali = await signUp(app, "ali@example.com", "Ali Hassan");
}, 180_000);

const as = (cookie: string) => ({
  get: (path: string) => request(app).get(`/api/lists${path}`).set("Cookie", cookie),
  post: (path: string, body: object = {}) =>
    request(app).post(`/api/lists${path}`).set("Cookie", cookie).send(body),
  patch: (path: string, body: object) =>
    request(app).patch(`/api/lists${path}`).set("Cookie", cookie).send(body),
  delete: (path: string) => request(app).delete(`/api/lists${path}`).set("Cookie", cookie),
});
async function offersOfProduct(slug: string) {
  const product = await Product.findOne({ slug }).orFail();
  return Offer.find({
    variant: { $in: await Variant.find({ product: product._id }).distinct("_id") },
  });
}

describe("/api/lists", () => {
  let gift = "";

  it("is 401 without sign-in, and makes Favorites on first use", async () => {
    expect((await request(app).get("/api/lists")).status).toBe(401);
    const res = await as(sara.cookie).get("");
    expect(res.status).toBe(200);
    expect(res.body.lists).toEqual([
      { id: expect.any(String), name: "Favorites", isDefault: true, count: 0, products: [] },
    ]);
    // Asking twice makes no second one.
    expect((await as(sara.cookie).get("")).body.lists).toHaveLength(1);
  });

  it("makes, renames and deletes named lists, but not Favorites", async () => {
    const made = await as(sara.cookie).post("", { name: "  Gift ideas " });
    expect(made.status).toBe(201);
    const [favorites, giftList] = made.body.lists;
    expect(giftList).toMatchObject({ name: "Gift ideas", isDefault: false });
    gift = giftList.id;

    expect((await as(sara.cookie).patch(`/${favorites.id}`, { name: "Faves" })).status).toBe(409);
    expect((await as(sara.cookie).delete(`/${favorites.id}`)).status).toBe(409);
    const trip = (await as(sara.cookie).post("", { name: "Summer trip" })).body.lists[2].id;
    const renamed = await as(sara.cookie).patch(`/${trip}`, { name: "Winter trip" });
    expect(renamed.body.lists[2].name).toBe("Winter trip");
    expect((await as(sara.cookie).delete(`/${trip}`)).body.lists).toHaveLength(2);
    // Someone else's list is not found.
    expect((await as(ali.cookie).get(`/${gift}`)).status).toBe(404);
    expect((await as(ali.cookie).delete(`/${gift}`)).status).toBe(404);
  });

  it("saves a product once and takes it out again", async () => {
    const add = () => as(sara.cookie).post(`/${gift}/items`, { product: NOVA });
    expect((await add()).body.lists[1]).toMatchObject({ count: 1, products: [NOVA] });
    expect((await add()).body.lists[1].count).toBe(1);
    expect((await as(sara.cookie).post(`/${gift}/items`, { product: "nope" })).status).toBe(404);
    await as(sara.cookie).post(`/${gift}/items`, { product: BULB });
    const removed = await as(sara.cookie).delete(`/${gift}/items/${BULB}`);
    expect(removed.body.lists[1].products).toEqual([NOVA]);
  });

  it("shows the price and stock change since an item was added", async () => {
    const before = (await as(sara.cookie).get(`/${gift}`)).body.items[0];
    expect(before).toMatchObject({ product: { slug: NOVA }, backInStock: false });
    expect(before.priceChangeCents).toBe(0);

    // The best Nova offer drops by $100.
    const best = before.product.offer.priceCents;
    await Offer.updateMany({ priceCents: best }, { $inc: { priceCents: -10000 } });
    const after = (await as(sara.cookie).get(`/${gift}`)).body.items[0];
    expect(after.priceChangeCents).toBe(-10000);
    await Offer.updateMany({ priceCents: best - 10000 }, { $inc: { priceCents: 10000 } });

    // Sold out when saved, back in stock now.
    const bulbOffers = await offersOfProduct(BULB);
    await Offer.updateMany({ _id: { $in: bulbOffers.map((o) => o._id) } }, { stock: 0 });
    await as(sara.cookie).post(`/${gift}/items`, { product: BULB });
    const soldOut = (await as(sara.cookie).get(`/${gift}`)).body.items[0];
    expect(soldOut).toMatchObject({ product: { slug: BULB }, backInStock: false });
    expect(soldOut.priceChangeCents).toBeUndefined();
    for (const o of bulbOffers) await Offer.updateOne({ _id: o._id }, { stock: o.stock });
    const restocked = (await as(sara.cookie).get(`/${gift}`)).body.items[0];
    expect(restocked.backInStock).toBe(true);
    expect(restocked.priceChangeCents).toBeUndefined();
  });

  it("shares a list by a private link that opens without signing in", async () => {
    const first = await as(sara.cookie).post(`/${gift}/share`);
    expect(first.status).toBe(200);
    const token = first.body.shareToken;
    expect(token).toMatch(/^[\w-]{20,40}$/);
    // Sharing again gives the same link.
    expect((await as(sara.cookie).post(`/${gift}/share`)).body.shareToken).toBe(token);
    expect((await as(sara.cookie).get("")).body.lists[1].shareToken).toBe(token);

    const opened = await request(app).get(`/api/lists/shared/${token}`);
    expect(opened.status).toBe(200);
    expect(opened.body).toMatchObject({ name: "Gift ideas", owner: "Sara K." });
    expect(opened.body.items.map((i: { product: { slug: string } }) => i.product.slug)).toEqual([
      BULB,
      NOVA,
    ]);
    expect((await request(app).get(`/api/lists/shared/${"x".repeat(22)}`)).status).toBe(404);
    expect((await request(app).get("/api/lists/shared/short")).status).toBe(400);
  });
});
