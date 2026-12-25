import type { Request } from "express";
import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { releaseEarnings } from "../../jobs/release-earnings.js";
import { qstash } from "../../lib/qstash.js";
import { countUsage } from "../../lib/usage.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { seedKarimiSales } from "../../seed/karimi.js";
import { useTestDb } from "../../test/db.js";
import { Address } from "../addresses/address.model.js";
import { ACCESS_COOKIE, signAccessToken } from "../auth/session.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { ProductType } from "../catalog/product-type.model.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { Notification } from "../notifications/notification.model.js";
import { Order, Package } from "../orders/order.model.js";
import { earningCents } from "../orders/place.js";
import { loadSettings } from "../settings/settings.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { post, rebuild } from "../wallets/ledger.js";
import { LedgerEntry } from "../wallets/ledger.model.js";
import { Wallet } from "../wallets/wallet.model.js";
import { assertNotProtected } from "./admin.js";
import { orderState } from "./orders.routes.js";

useTestDb({ replSet: true });
const app = createApp();

let owner: Types.ObjectId;
let sara: Types.ObjectId;
let buyer: Types.ObjectId;
const as = (user: Types.ObjectId) => `${ACCESS_COOKIE}=${signAccessToken(String(user))}`;
const get = (path: string, user = owner) => request(app).get(path).set("Cookie", as(user));
const send = (method: "post" | "patch" | "delete", path: string, body: object = {}, user = owner) =>
  request(app)[method](path).set("Cookie", as(user)).send(body);
const idOf = async (email: string) => (await User.findOne({ email }).orFail())._id;
const userWallet = async (owner: Types.ObjectId) =>
  (await Wallet.findOne({ kind: "user", owner }).lean())?.availableCents ?? 0;

/** A paid order of one offer from each of three stores, bought with the buyer's wallet. */
async function buyThree() {
  const cookie = as(buyer);
  for (const [slug, store] of [
    ["iphone-16-pro", "techhaus"],
    ["marshall-monitor-iii-a-n-c", "secondlife"],
    ["xiaomi-smart-led-bulb-2-pack", "mobile-hub"],
  ] as const) {
    const product = await Product.findOne({ slug }).orFail();
    const storeId = (await Store.findOne({ slug: store }).orFail())._id;
    const variants = await Variant.find({ product: product._id }).distinct("_id");
    const offer = await Offer.findOneAndUpdate(
      { store: storeId, variant: { $in: variants } },
      { $inc: { stock: 1 } }, // each test buys one more
      { sort: { priceCents: 1 } },
    ).orFail();
    await request(app).post("/api/cart/items").set("Cookie", cookie).send({ offerId: offer._id });
  }
  const address = await Address.findOne({ user: buyer }).orFail();
  const res = await request(app)
    .post("/api/checkout/pay")
    .set("Cookie", cookie)
    .send({ addressId: address._id });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const order = await Order.findOne({ number: res.body.orderNumber }).orFail();
  return { order, packages: await Package.find({ order: order._id }).sort({ _id: 1 }) };
}

beforeAll(async () => {
  await seedAccounts({
    name: "Owner",
    email: "owner@example.com",
    password: "correct horse battery",
  });
  await seedCatalog();
  await seedKarimiSales();
  owner = (await User.findOne({ isOwner: true }).orFail())._id;
  sara = await idOf("sara.karimi@example.com");
  buyer = (await User.create({ name: "Hamid Rezaei", email: "hamid@example.com" }))._id;
  await Address.create({
    user: buyer,
    label: "home",
    fullName: "Hamid Rezaei",
    phone: "+964 750 000 0000",
    street: "Gulan Street",
    city: "Erbil",
    country: "Iraq",
    lat: 36.19,
    lng: 44.01,
  });
  await post([
    {
      wallet: { kind: "user", owner: buyer },
      type: "deposit",
      amountCents: 5_000_000, // every buyThree() is about $1,100
      ref: { kind: "payment", id: "pi_admin_test" },
    },
  ]);
}, 300_000);

describe("admin access (9.1)", () => {
  it("lets only a signed-in, unblocked Super-admin in", async () => {
    expect((await request(app).get("/api/admin/dashboard")).status).toBe(401);
    expect((await get("/api/admin/dashboard", sara)).status).toBe(403);
    const blocked = await User.create({
      name: "Maya Rahimi",
      email: "maya@example.com",
      roles: ["user", "superadmin"],
      blocked: true,
    });
    expect((await get("/api/admin/settings", blocked._id)).body.error.code).toBe("blocked");
    expect((await get("/api/admin/dashboard")).status).toBe(200);
  });

  it("refuses an action on the Owner admin or a seeded account by another admin", () => {
    const other = { user: { _id: new Types.ObjectId() } } as unknown as Request;
    const refused = (target: object) => {
      try {
        assertNotProtected({ _id: new Types.ObjectId(), ...target }, other);
      } catch (err) {
        return (err as { status: number; code: string }).code;
      }
    };
    expect(refused({ isOwner: true, isSeed: true })).toBe("protected_account");
    expect(refused({ isSeed: true })).toBe("protected_account");
    expect(refused({})).toBeUndefined();
    // Their own account is the route's rule, not this check's.
    const self = { user: { _id: owner } } as unknown as Request;
    expect(() => assertNotProtected({ _id: owner, isOwner: true }, self)).not.toThrow();
  });
});

describe("GET /api/admin/dashboard (9.1)", () => {
  it("sums 30 days of sales, counts what waits and today's free-tier usage", async () => {
    countUsage("qstash", 3);
    await new Promise((r) => setTimeout(r, 200));
    const res = await get("/api/admin/dashboard");
    expect(res.body.days).toHaveLength(30);
    const chart = res.body.days.reduce(
      (s: number, d: { salesCents: number }) => s + d.salesCents,
      0,
    );
    expect(res.body.last30.salesCents).toBe(chart);
    expect(res.body.last30.salesCents).toBeGreaterThan(0); // Karimi Tech's seeded sales
    expect(res.body.last30.commissionCents).toBeGreaterThan(0);
    expect(res.body.packages.delivered).toBeGreaterThan(0);
    expect(res.body.waiting).toMatchObject({ categoryRequests: { n: expect.any(Number) } });
    const usage = Object.fromEntries(res.body.usage.map((u: { key: string }) => [u.key, u]));
    expect(Object.keys(usage).sort()).toEqual([
      "blob",
      "deepl",
      "email",
      "mongodb",
      "pusher",
      "qstash",
    ]);
    expect(usage.qstash.used).toBeGreaterThanOrEqual(3);
    expect(usage.qstash.limit).toBe(1000);
    expect(usage.mongodb.used).toBeGreaterThan(0);
  });
});

describe("/api/admin/settings (9.2)", () => {
  const patch = (body: object) => send("patch", "/api/admin/settings", body);

  it("refuses every value outside its limits", async () => {
    for (const body of [
      { autoProcessingSeconds: 4 },
      { autoProcessingSeconds: 3601 },
      { autoProcessingSeconds: 10.5 },
      { commissionPercent: -1 },
      { commissionPercent: 30.5 },
      { shippingFeeCents: -1 },
      { shippingFeeCents: 4.5 },
      { freeShippingFromCents: -100 },
    ]) {
      const res = await patch(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(Object.keys(res.body.error.fields)).toEqual(Object.keys(body));
    }
    expect((await loadSettings()).autoProcessingSeconds).toBe(10);
  });

  it("saves values at the limits and keeps a history of each change", async () => {
    let res = await patch({ autoProcessingSeconds: 5, commissionPercent: 0 });
    expect(res.status).toBe(200);
    res = await patch({ autoProcessingSeconds: 3600, commissionPercent: 30, shippingFeeCents: 0 });
    expect(res.body.settings).toMatchObject({
      autoProcessingSeconds: 3600,
      commissionPercent: 30,
      shippingFeeCents: 0,
    });
    expect(res.body.history[0]).toMatchObject({ field: expect.any(String), by: "Owner" });
    expect(res.body.history).toHaveLength(5);
    // An unchanged value is not a change.
    expect((await patch({ commissionPercent: 30 })).body.history).toHaveLength(5);
    await patch({ autoProcessingSeconds: 10, commissionPercent: 5, shippingFeeCents: 499 });
  });

  it("restarts every waiting item when auto-processing is turned back on", async () => {
    await patch({ autoProcessing: false });
    await buyThree(); // three packages wait in Paid
    const publish = qstash!.publishJSON as unknown as { mock: { calls: unknown[] } };
    const before = publish.mock.calls.length;
    const res = await patch({ autoProcessing: true });
    expect(res.body.restarted).toBeGreaterThanOrEqual(3);
    expect(publish.mock.calls.length - before).toBe(res.body.restarted);
    // Already on: nothing is restarted.
    expect((await patch({ autoProcessing: true })).body.restarted).toBeUndefined();
  });
});

describe("/api/admin/products (9.3)", () => {
  it("lists catalog products with counts, search and a status filter", async () => {
    const all = await get("/api/admin/products");
    const { counts } = all.body;
    expect(counts.all).toBe(counts.live + counts.no_offers + counts.hidden);
    expect(all.body.total).toBe(counts.all);
    const nova = await get("/api/admin/products?q=iphone 16 pro");
    expect(nova.body.products[0]).toMatchObject({
      id: expect.stringMatching(/^[0-9a-f]{24}$/),
      slug: "iphone-16-pro",
      brand: "Apple",
      type: "Phone",
      status: "live",
      sellers: expect.any(Number),
    });
    expect(nova.body.products[0].sellers).toBeGreaterThan(1);
    const byBrand = await get("/api/admin/products?q=marshall");
    expect(byBrand.body.products.every((p: { brand: string }) => p.brand === "Marshall")).toBe(
      true,
    );
    const live = await get("/api/admin/products?status=live");
    expect(live.body.products.every((p: { status: string }) => p.status === "live")).toBe(true);
    expect((await get("/api/admin/products?status=nope")).status).toBe(400);
  });

  it("edits the title in the source language, and keeps a fix in another as a hand fix", async () => {
    const res = await send("patch", "/api/admin/products/redmi-note-14-pro-plus-5g", {
      title: "Redmi Note 14 Pro Plus 5G phone",
    });
    expect(res.status).toBe(200);
    let orra = await Product.findOne({ slug: "redmi-note-14-pro-plus-5g" }).orFail();
    expect(orra.title.en).toBe("Redmi Note 14 Pro Plus 5G phone");
    await request(app)
      .patch("/api/admin/products/redmi-note-14-pro-plus-5g")
      .set("Cookie", as(owner))
      .set("Accept-Language", "fa")
      .send({ title: "گوشی ردمی نوت ۱۴ پرو پلاس" });
    orra = await Product.findOne({ slug: "redmi-note-14-pro-plus-5g" }).orFail();
    expect(orra.title.fa).toBe("گوشی ردمی نوت ۱۴ پرو پلاس");
    expect(orra.title.edited).toContain("fa");
    expect(orra.title.en).toBe("Redmi Note 14 Pro Plus 5G phone");
  });

  it("moves a product only within its type, and checks the brand", async () => {
    const res = await send("patch", "/api/admin/products/redmi-note-14-pro-plus-5g", {
      category: "laptops",
      brand: "nope",
    });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(["brand", "category"]);
    expect(
      (
        await send("patch", "/api/admin/products/redmi-note-14-pro-plus-5g", {
          category: "foldables",
        })
      ).status,
    ).toBe(200);
    await send("patch", "/api/admin/products/redmi-note-14-pro-plus-5g", {
      category: "smartphones",
    });
  });

  it("hides a product from the store and shows it again", async () => {
    await send("patch", "/api/admin/products/redmi-note-14-pro-plus-5g", { hidden: true });
    expect((await request(app).get("/api/products/redmi-note-14-pro-plus-5g")).status).toBe(404);
    const hidden = await get("/api/admin/products?status=hidden");
    expect(hidden.body.products.map((p: { slug: string }) => p.slug)).toContain(
      "redmi-note-14-pro-plus-5g",
    );
    await send("patch", "/api/admin/products/redmi-note-14-pro-plus-5g", { hidden: false });
    expect((await request(app).get("/api/products/redmi-note-14-pro-plus-5g")).status).toBe(200);
    expect((await send("patch", "/api/admin/products/nope", { hidden: true })).status).toBe(404);
  });
});

describe("/api/admin/products/pending (9.4)", () => {
  const submit = async (title: string) => {
    const nova = await Product.findOne({ slug: "iphone-16-pro" }).orFail();
    const product = await Product.create({
      title: { en: title, source: "en" },
      slug: title.toLowerCase().replace(/\W+/g, "-"),
      images: ["https://example.com/a.jpg"],
      brand: nova.brand,
      category: nova.category,
      values: { ...(nova.values as object), battery: 1 },
      status: "pending",
      createdBy: sara,
      duplicates: [nova._id],
    });
    const novaVariant = await Variant.findOne({ product: nova._id }).orFail();
    const variant = await Variant.create({
      product: product._id,
      axes: novaVariant.axes,
      sku: `${product.slug}-1`,
    });
    const store = await Store.findOne({ owner: sara }).orFail();
    const offer = await Offer.create({
      store: store._id,
      variant: variant._id,
      condition: "new",
      priceCents: 88_000,
      stock: 2,
      handlingDays: 1,
    });
    return { product, offer, target: novaVariant };
  };

  it("lists pending products with their duplicates and the differences", async () => {
    await submit("iPhone 16 Pro 256GB Graphite");
    const res = await get("/api/admin/products/pending");
    const item = res.body.products.find(
      (p: { slug: string }) => p.slug === "iphone-16-pro-256gb-graphite",
    );
    expect(item).toMatchObject({ seller: "Karimi Tech", brand: "Apple" });
    const [dupe] = item.duplicates;
    expect(dupe.slug).toBe("iphone-16-pro");
    const row = (label: string) =>
      dupe.comparison.find((r: { label: string }) => r.label === label);
    expect(row("Title").differs).toBe(true);
    expect(row("Category").differs).toBe(false);
    expect(
      dupe.comparison.some(
        (r: { label: string; differs: boolean }) => r.differs && r.label !== "Title",
      ),
    ).toBe(true);
  });

  it("merges: the seller's offer moves onto the existing product", async () => {
    const { product, offer, target } = await submit("iPhone 16 Pro duplicate");
    const res = await send("post", `/api/admin/products/pending/${product.slug}/merge`, {
      into: "iphone-16-pro",
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect((await Offer.findById(offer._id).orFail()).variant.equals(target._id)).toBe(true);
    const merged = await Product.findById(product._id).orFail();
    expect(merged.status).toBe("merged");
    expect(String(merged.mergedInto)).toBe(String(target.product));
    // Not pending any more.
    const again = await send("post", `/api/admin/products/pending/${product.slug}/merge`, {
      into: "iphone-16-pro",
    });
    expect(again.status).toBe(404);
    const { product: other } = await submit("iPhone 16 Pro third");
    const bad = await send("post", `/api/admin/products/pending/${other.slug}/merge`, {
      into: "nope",
    });
    expect(bad.status).toBe(404);
  });

  it("approves, telling the seller, and rejects with a reason", async () => {
    const { product } = await submit("iPhone 16 Pro approve me");
    expect(
      (await send("post", `/api/admin/products/pending/${product.slug}/approve`)).body,
    ).toEqual({
      slug: product.slug,
      status: "live",
    });
    expect(
      await Notification.exists({ user: sara, kind: "product_live", "data.product": product.slug }),
    ).toBeTruthy();
    expect((await send("post", `/api/admin/products/pending/${product.slug}/approve`)).status).toBe(
      404,
    );

    const { product: bad } = await submit("iPhone 16 Pro reject me");
    const short = await send("post", `/api/admin/products/pending/${bad.slug}/reject`, {
      reason: "no",
    });
    expect(short.status).toBe(400);
    await send("post", `/api/admin/products/pending/${bad.slug}/reject`, {
      reason: "The photos show another phone",
    });
    expect(await Product.findById(bad._id).lean()).toMatchObject({
      status: "rejected",
      rejectReason: "The photos show another phone",
    });
  });
});

describe("/api/admin/categories and /api/admin/brands (9.5)", () => {
  const names = (en: string) => ({ en, fa: `${en} fa`, ar: `${en} ar`, ckb: `${en} ckb` });
  let phone: string;
  let general: string;
  beforeAll(async () => {
    phone = String((await ProductType.findOne({ name: "Phone" }).orFail())._id);
    general = String((await ProductType.findOne({ name: "General" }).orFail())._id);
  });

  it("adds a category with four names, refusing a missing name or parent", async () => {
    const wearables = await Category.findOne({ slug: "wearables" }).orFail();
    const res = await send("post", "/api/admin/categories", {
      name: names("Smart rings"),
      parent: String(wearables._id),
      productType: general,
      icon: "circle",
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.slug).toBe("smart-rings");
    const rings = await Category.findById(res.body.id).orFail();
    expect(rings.name).toMatchObject({
      en: "Smart rings",
      fa: "Smart rings fa",
      ckb: "Smart rings ckb",
    });
    const list = await get("/api/admin/categories");
    expect(
      list.body.categories.find((c: { slug: string }) => c.slug === "smart-rings"),
    ).toMatchObject({
      parent: String(wearables._id),
      productType: { name: "General" },
      products: 0,
    });

    const missing = await send("post", "/api/admin/categories", {
      name: { en: "Rings", fa: "", ar: "x", ckb: "x" },
      productType: general,
    });
    expect(Object.keys(missing.body.error.fields)).toEqual(
      expect.arrayContaining(["name.fa", "name.ar"]),
    );
    const parent = await send("post", "/api/admin/categories", {
      name: names("Rings"),
      parent: String(new Types.ObjectId()),
      productType: general,
    });
    expect(parent.body.error.fields.parent).toBeDefined();
  });

  it("moves a category, never under itself", async () => {
    const top = await send("post", "/api/admin/categories", {
      name: names("Gadgets"),
      productType: general,
    });
    const child = await send("post", "/api/admin/categories", {
      name: names("Gadget kits"),
      parent: top.body.id,
      productType: general,
    });
    const loop = await send("patch", `/api/admin/categories/${top.body.id}`, {
      parent: child.body.id,
    });
    expect(loop.body.error.fields.parent).toBe("A category cannot go under itself");
    const self = await send("patch", `/api/admin/categories/${top.body.id}`, {
      parent: top.body.id,
    });
    expect(self.status).toBe(400);
    const accessories = await Category.findOne({ slug: "accessories" }).orFail();
    const moved = await send("patch", `/api/admin/categories/${child.body.id}`, {
      parent: String(accessories._id),
      name: names("Kits"),
    });
    expect(moved.status).toBe(200);
    expect(await Category.findById(child.body.id).lean()).toMatchObject({
      parent: accessories._id,
      name: { en: "Kits" },
    });
    // Back to the top level.
    await send("patch", `/api/admin/categories/${child.body.id}`, { parent: null });
    expect((await Category.findById(child.body.id).lean())?.parent).toBeUndefined();
  });

  it("changes a type only while empty, and removes only an empty category", async () => {
    const smartphones = await Category.findOne({ slug: "smartphones" }).orFail();
    const retype = await send("patch", `/api/admin/categories/${smartphones._id}`, {
      productType: general,
    });
    expect(retype.body.error.code).toBe("has_products");
    expect((await send("delete", `/api/admin/categories/${smartphones._id}`)).body.error.code).toBe(
      "has_products",
    );
    const phones = await Category.findOne({ slug: "phones" }).orFail();
    expect((await send("delete", `/api/admin/categories/${phones._id}`)).body.error.code).toBe(
      "has_children",
    );
    const empty = await send("post", "/api/admin/categories", {
      name: names("Empty"),
      productType: phone,
    });
    expect(
      (await send("patch", `/api/admin/categories/${empty.body.id}`, { productType: general }))
        .status,
    ).toBe(200);
    expect((await send("delete", `/api/admin/categories/${empty.body.id}`)).status).toBe(204);
    expect(await Category.exists({ _id: empty.body.id })).toBeNull();
    expect((await send("delete", `/api/admin/categories/${empty.body.id}`)).status).toBe(404);
  });

  it("adds, renames and switches brands, refusing a taken name", async () => {
    const wearables = await Category.findOne({ slug: "wearables" }).orFail();
    const res = await send("post", "/api/admin/brands", {
      name: "Zeno",
      categories: [String(wearables._id)],
    });
    expect(res.status).toBe(201);
    expect((await send("post", "/api/admin/brands", { name: "zeno" })).body.error.code).toBe(
      "duplicate_name",
    );
    const bad = await send("post", "/api/admin/brands", {
      name: "Yolo",
      categories: [String(new Types.ObjectId())],
    });
    expect(bad.body.error.fields.categories).toBeDefined();
    const nova = await Brand.findOne({ slug: "apple" }).orFail();
    expect(
      (await send("patch", `/api/admin/brands/${res.body.id}`, { name: "APPLE" })).status,
    ).toBe(409);
    // Its own name in other letters is fine.
    expect((await send("patch", `/api/admin/brands/${nova._id}`, { name: "APPLE" })).status).toBe(
      200,
    );
    await send("patch", `/api/admin/brands/${nova._id}`, { name: "Apple", hidden: true });
    const shown = async () =>
      (await request(app).get("/api/brands")).body.brands.map((b: { slug: string }) => b.slug);
    expect(await shown()).not.toContain("apple");
    const admin = await get("/api/admin/brands");
    expect(admin.body.brands.find((b: { slug: string }) => b.slug === "apple")).toMatchObject({
      hidden: true,
      products: expect.any(Number),
    });
    await send("patch", `/api/admin/brands/${nova._id}`, { hidden: false });
    expect(await shown()).toContain("apple");
  });
});

describe("/api/admin/types (9.6)", () => {
  const field = (label: string, more: object = {}) => ({ label, kind: "text", ...more });

  it("refuses an empty or taken name", async () => {
    expect(
      (await send("post", "/api/admin/types", { name: " ", fields: [] })).body.error.fields.name,
    ).toBe("Enter a name");
    expect(
      (await send("post", "/api/admin/types", { name: "phone", fields: [] })).body.error.code,
    ).toBe("duplicate_name");
  });

  it("refuses two fields with one name and a choice field with fewer than 2 choices", async () => {
    const res = await send("post", "/api/admin/types", {
      name: "Camera",
      fields: [
        field("Sensor"),
        field("sensor"),
        { label: "Mount", kind: "choice", choices: [{ label: "E" }] },
        { label: "Lens", kind: "choice", choices: [{ label: "Kit" }, { label: "kit" }] },
        { label: "Grip", kind: "choice" },
      ],
    });
    expect(res.body.error.fields).toEqual({
      "fields.1.label": "Two fields have this name",
      "fields.2.choices": "Add at least 2 different choices",
      "fields.3.choices": "Add at least 2 different choices",
      "fields.4.choices": "Add at least 2 different choices",
    });
    const empty = await send("post", "/api/admin/types", { name: "Camera", fields: [field(" ")] });
    expect(empty.body.error.fields).toEqual({ "fields.0.label": "Enter a name" });
  });

  it("adds a type, edits it, and removing a field hides it", async () => {
    const res = await send("post", "/api/admin/types", {
      name: "Camera",
      fields: [
        { label: "Megapixels", kind: "number", unit: "MP", required: true, filter: true },
        { label: "Mount", kind: "choice", choices: [{ label: "E" }, { label: "RF" }], axis: true },
        field("Sensor", { translated: true }),
      ],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    let type = await ProductType.findById(res.body.id).orFail();
    expect(type.fields.map((f) => f.key)).toEqual(["megapixels", "mount", "sensor"]);
    expect(type.fields[1]!.choices!.map((c) => c.key)).toEqual(["e", "rf"]);

    const kind = await send("patch", `/api/admin/types/${res.body.id}`, {
      fields: [{ key: "megapixels", label: "Megapixels", kind: "text" }],
    });
    expect(kind.body.error.fields["fields.0.kind"]).toBe("A field's kind cannot change");

    const edit = await send("patch", `/api/admin/types/${res.body.id}`, {
      name: "Cameras",
      fields: [
        {
          key: "mount",
          label: "Lens mount",
          kind: "choice",
          choices: [{ key: "rf", label: "RF" }, { label: "Z" }],
        },
        { key: "megapixels", label: "Megapixels", kind: "number", unit: "MP" },
      ],
    });
    expect(edit.status, JSON.stringify(edit.body)).toBe(200);
    type = await ProductType.findById(res.body.id).orFail();
    expect(type.name).toBe("Cameras");
    expect(type.fields.map((f) => [f.key, f.removed])).toEqual([
      ["mount", false],
      ["megapixels", false],
      ["sensor", true],
    ]);
    expect(type.fields[0]!.label.en).toBe("Lens mount");
    expect(type.fields[0]!.choices!.map((c) => c.key)).toEqual(["rf", "z"]);
    const list = await get("/api/admin/types");
    const cameras = list.body.types.find((t: { name: string }) => t.name === "Cameras");
    expect(cameras.fields.at(-1)).toMatchObject({ key: "sensor", removed: true });
    const phone = list.body.types.find((t: { name: string }) => t.name === "Phone");
    expect(phone.products).toBeGreaterThan(0);
  });
});

describe("/api/admin/orders (9.7)", () => {
  it("works out an order's label from its packages", () => {
    expect(orderState(["sending", "checking", "delivered"])).toBe("partly_delivered");
    expect(orderState(["paid", "cancelled"])).toBe("paid");
    expect(orderState(["cancelled", "cancelled"])).toBe("cancelled");
    expect(orderState(["checking", "paid"])).toBe("checking");
    expect(orderState(["delivered", "return_requested"])).toBe("return_requested");
  });

  it("lists orders with search by order, buyer or seller and status filters", async () => {
    const { order } = await buyThree();
    const byNumber = await get(`/api/admin/orders?q=${order.number}`);
    expect(byNumber.body.orders).toHaveLength(1);
    expect(byNumber.body.orders[0]).toMatchObject({
      number: order.number,
      buyer: "Hamid Rezaei",
      status: "paid",
      packages: expect.arrayContaining([{ store: "TechHaus", status: "paid" }]),
    });
    expect((await get("/api/admin/orders?q=hamid")).body.total).toBeGreaterThanOrEqual(1);
    const bySeller = await get("/api/admin/orders?q=secondlife");
    expect(bySeller.body.orders.map((o: { number: string }) => o.number)).toContain(order.number);
    const delivered = await get("/api/admin/orders?status=delivered");
    expect(delivered.body.orders.every((o: { status: string }) => o.status === "delivered")).toBe(
      true,
    );
    expect(delivered.body.total).toBe(delivered.body.counts.delivered);
  });

  it("moves each package a step by hand while auto-processing is off", async () => {
    await send("patch", "/api/admin/settings", { autoProcessing: false });
    const { order, packages } = await buyThree();
    const id = String(packages[0]!._id);
    const publish = qstash!.publishJSON as unknown as { mock: { calls: unknown[] } };
    const before = publish.mock.calls.length;
    const step = (to: string) => send("post", `/api/admin/packages/${id}/step`, { to });

    expect((await step("sending")).body.error.code).toBe("not_allowed");
    for (const to of ["checking", "sending", "delivered"]) {
      const res = await step(to);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
    }
    expect((await step("delivered")).status).toBe(409);
    expect(publish.mock.calls.length).toBe(before); // nothing scheduled while off
    const pkg = await Package.findById(id).orFail();
    expect(pkg.status).toBe("delivered");
    expect(pkg.deliveredAt).toBeInstanceOf(Date);
    expect(pkg.history.at(-1)!.by!.equals(owner)).toBe(true);
    expect(await Notification.countDocuments({ user: buyer, kind: "package_delivered" })).toBe(1);

    const page = await get(`/api/admin/orders/${order.number}`);
    expect(page.status).toBe(200);
    expect(page.body.packages).toHaveLength(3);
    expect(page.body.packages[0]).toMatchObject({ status: "delivered", cancellable: false });
    expect(page.body.packages[0].next).toBeUndefined();
    expect(page.body.packages[1]).toMatchObject({
      status: "paid",
      next: "checking",
      cancellable: true,
    });
    expect(page.body.buyer).toMatchObject({ name: "Hamid Rezaei", orders: 3 });
    expect(page.body.activity[0]).toMatchObject({
      kind: "status",
      package: 1,
      status: "delivered",
      by: "Owner",
    });
    expect(page.body.activity.at(-1)).toMatchObject({ kind: "placed", by: "Hamid Rezaei" });
    expect((await get("/api/admin/orders/SA-1")).status).toBe(404);
    await send("patch", "/api/admin/settings", { autoProcessing: true });
  });

  it("shows an order whose packages were saved before refunds existed", async () => {
    const { order } = await buyThree();
    await Package.collection.updateMany({ order: order._id }, { $unset: { refunds: "" } });
    const page = await get(`/api/admin/orders/${order.number}`);
    expect(page.status, JSON.stringify(page.body)).toBe(200);
    expect(page.body.packages[0].refundedCents).toBe(0);
  });

  it("cancels a package for the buyer and refunds part of a delivered one", async () => {
    await send("patch", "/api/admin/settings", { autoProcessing: false });
    const { order, packages } = await buyThree();
    const [first, second] = packages.map((p) => String(p._id));
    const wallet = await userWallet(buyer);

    const cancelled = await send("post", `/api/admin/packages/${second}/cancel`);
    expect(cancelled.status, JSON.stringify(cancelled.body)).toBe(200);
    expect(await userWallet(buyer)).toBe(wallet + cancelled.body.refundCents);
    expect((await send("post", `/api/admin/packages/${second}/cancel`)).body.error.code).toBe(
      "not_cancellable",
    );
    expect(
      (
        await send("post", `/api/admin/packages/${second}/refund`, {
          amountCents: 100,
          reason: "goodwill",
        })
      ).body.error.code,
    ).toBe("not_refundable");

    for (const to of ["checking", "sending", "delivered"]) {
      await send("post", `/api/admin/packages/${first}/step`, { to });
    }
    const pkg = await Package.findById(first).orFail();
    const seller = await Wallet.findOne({ kind: "seller", owner: pkg.store }).orFail();
    const after = await userWallet(buyer);
    const tooMuch = await send("post", `/api/admin/packages/${first}/refund`, {
      amountCents: pkg.itemsTotalCents + pkg.shippingCents + 1,
      reason: "damaged",
    });
    expect(tooMuch.body.error.fields.amountCents).toBeDefined();
    const res = await send("post", `/api/admin/packages/${first}/refund`, {
      amountCents: 5000,
      reason: "damaged",
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(await userWallet(buyer)).toBe(after + 5000);
    const sellerAfter = await Wallet.findById(seller._id).orFail();
    expect(sellerAfter.pendingCents).toBe(seller.pendingCents - 5000);
    expect(await rebuild(seller._id)).toEqual({
      availableCents: sellerAfter.availableCents,
      pendingCents: sellerAfter.pendingCents,
    });

    const page = await get(`/api/admin/orders/${order.number}`);
    expect(page.body.payment.refundedCents).toBe(5000);
    expect(page.body.packages[0]).toMatchObject({
      refundedCents: 5000,
      refundableCents:
        Math.min(
          pkg.itemsTotalCents + pkg.shippingCents - pkg.discountShareCents,
          earningCents(pkg),
        ) - 5000,
    });
    expect(page.body.activity[0]).toMatchObject({
      kind: "refund",
      amountCents: 5000,
      reason: "damaged",
      by: "Owner",
    });
    await send("patch", "/api/admin/settings", { autoProcessing: true });
  });

  it("never moves a refunded part twice: a later cancel and the earnings release leave it out", async () => {
    await send("patch", "/api/admin/settings", { autoProcessing: false });
    const { packages } = await buyThree();
    const [a, b] = packages.map((p) => String(p._id)) as [string, string];
    const refund = (id: string, amountCents: number) =>
      send("post", `/api/admin/packages/${id}/refund`, { amountCents, reason: "goodwill" });
    // Refunded while Paid, then cancelled: the buyer gets back exactly what they paid.
    const pkgA = await Package.findById(a).orFail();
    const paidA = pkgA.itemsTotalCents + pkgA.shippingCents - pkgA.discountShareCents;
    const before = await userWallet(buyer);
    expect((await refund(a, 1000)).status).toBe(200);
    const cancelled = await send("post", `/api/admin/packages/${a}/cancel`);
    expect(cancelled.body.refundCents).toBe(paidA - 1000);
    expect(await userWallet(buyer)).toBe(before + paidA);

    // Refunded from the pending earning, then released: only the rest moves to available.
    for (const to of ["checking", "sending", "delivered"]) {
      await send("post", `/api/admin/packages/${b}/step`, { to });
    }
    const pkgB = await Package.findById(b).orFail();
    const paidB = pkgB.itemsTotalCents + pkgB.shippingCents - pkgB.discountShareCents;
    const over = Math.min(paidB, earningCents(pkgB)) + 1;
    expect((await refund(b, over)).status).toBe(400);
    expect((await refund(b, 2000)).status).toBe(200);
    expect(await releaseEarnings(new Date(Date.now() + 8 * 86_400_000))).toBeGreaterThanOrEqual(1);
    const available = await LedgerEntry.findOne({
      "ref.id": b,
      type: "seller_earning",
      bucket: "available",
    }).lean();
    expect(available?.amountCents).toBe(earningCents(pkgB) - 2000);

    for (const w of await Wallet.find({ kind: "seller" }).lean()) {
      expect(await rebuild(w._id)).toEqual({
        availableCents: w.availableCents,
        pendingCents: w.pendingCents,
      });
    }
    await send("patch", "/api/admin/settings", { autoProcessing: true });
  });
});
