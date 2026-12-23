import type { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { advance, ITEMS } from "../../jobs/advance.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { seedKarimiSales } from "../../seed/karimi.js";
import { useTestDb } from "../../test/db.js";
import { blobUrl } from "../../test/engagement.js";
import { ACCESS_COOKIE, signAccessToken } from "../auth/session.js";
import { Category } from "../catalog/category.model.js";
import { PricePoint } from "../catalog/price-history.js";
import { ProductType } from "../catalog/product-type.model.js";
import { Product } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { List } from "../lists/list.model.js";
import { Notification } from "../notifications/notification.model.js";
import { Package } from "../orders/order.model.js";
import { CategoryRequest } from "../requests/category-request.model.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { Wallet } from "../wallets/wallet.model.js";

useTestDb({ replSet: true });
const app = createApp();

let sara: Types.ObjectId;
let karimi: Types.ObjectId;
let omarHaddad: Types.ObjectId; // TechHaus
let ali: Types.ObjectId;
const as = (user: Types.ObjectId) => `${ACCESS_COOKIE}=${signAccessToken(String(user))}`;
const get = (path: string, user = sara) => request(app).get(path).set("Cookie", as(user));
const send = (method: "post" | "patch", path: string, body: object, user = sara) =>
  request(app)[method](path).set("Cookie", as(user)).send(body);
const idOf = async (email: string) => (await User.findOne({ email }).orFail())._id;

beforeAll(async () => {
  await seedAccounts({
    name: "Owner",
    email: "owner@example.com",
    password: "correct horse battery",
  });
  await seedCatalog();
  await seedKarimiSales();
  sara = await idOf("sara.karimi@example.com");
  omarHaddad = await idOf("techhaus@example.com");
  ali = await idOf("ali.hassan@example.com");
  karimi = (await Store.findOne({ owner: sara }).orFail())._id;
}, 300_000);

describe("seller access", () => {
  it("needs a signed-in seller with a store", async () => {
    expect((await request(app).get("/api/seller/dashboard")).status).toBe(401);
    expect((await get("/api/seller/dashboard", ali)).status).toBe(403);
    await User.updateOne({ _id: ali }, { $addToSet: { roles: "seller" } });
    const res = await get("/api/seller/dashboard", ali);
    expect(res.body.error.code).toBe("no_store");
    await User.updateOne({ _id: ali }, { $pull: { roles: "seller" } });
  });
});

describe("GET /api/seller/dashboard (8.3)", () => {
  it("adds up Karimi Tech's seeded sales, packages to handle and wallet", async () => {
    const res = await get("/api/seller/dashboard");
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.toHandle).toEqual({ paid: 2, checking: 1 });

    const sold = await Package.find({ store: karimi }).lean();
    expect(res.body.days).toHaveLength(30);
    const daysTotal = res.body.days.reduce(
      (n: number, d: { salesCents: number }) => n + d.salesCents,
      0,
    );
    expect(daysTotal).toBe(sold.reduce((n, p) => n + p.itemsTotalCents, 0));
    const month = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth()));
    const thisMonth = sold.filter((p) => p.createdAt >= month);
    expect(res.body.month).toEqual({
      salesCents: thisMonth.reduce((n, p) => n + p.itemsTotalCents, 0),
      commissionCents: thisMonth.reduce((n, p) => n + p.commissionCents, 0),
    });

    const wallet = await Wallet.findOne({ kind: "seller", owner: karimi }).orFail();
    expect(res.body.wallet).toEqual({
      availableCents: wallet.availableCents,
      pendingCents: wallet.pendingCents,
    });
    // Five earnings are past their return window, eight are still pending.
    const released = sold.filter((p) => p.earningReleasedAt);
    expect(released).toHaveLength(5);
    expect(wallet.availableCents).toBe(
      released.reduce((n, p) => n + p.itemsTotalCents - p.commissionCents + p.shippingCents, 0),
    );
  });
});

describe("/api/seller/packages (8.8)", () => {
  it("lists each tab with its count, label and buyer", async () => {
    const res = await get("/api/seller/packages");
    expect(res.status).toBe(200);
    expect(res.body.counts).toEqual({ to_handle: 3, on_the_way: 2, done: 8 });
    expect(res.body.packages.map((p: { status: string }) => p.status)).toEqual([
      "paid",
      "paid",
      "checking",
    ]);
    const first = res.body.packages.find((p: { buyer: string }) => p.buyer === "Ali H.");
    expect(first).toMatchObject({
      city: "Baghdad",
      next: "checking",
      label: expect.stringMatching(/^PK-\d{5}-1$/),
    });
    expect((await get("/api/seller/packages?tab=done")).body.packages).toHaveLength(8);
  });

  it("allows only Paid → Checking → Sending, by the store's own seller", async () => {
    const pkg = await Package.findOne({ store: karimi, status: "paid" }).orFail();
    const step = (status: string, user = sara) =>
      send("post", `/api/seller/packages/${pkg._id}/status`, { status }, user);

    expect((await step("sending")).status).toBe(409);
    expect((await step("checking", omarHaddad)).status).toBe(404);
    expect((await step("checking")).status).toBe(200);
    expect(await Notification.exists({ user: pkg.user, kind: "package_checking" })).toBeTruthy();
    expect((await step("checking")).status).toBe(409);
    expect((await step("sending")).status).toBe(200);
    expect((await step("sending")).body.error.code).toBe("not_allowed");
    expect((await step("delivered")).status).toBe(400);
  });
});

describe("/api/seller/offers (8.4, 8.5)", () => {
  it("lists the store's offers with their state", async () => {
    const res = await get("/api/seller/offers");
    expect(res.status).toBe(200);
    expect(res.body.offers).toHaveLength(8);
    const speaker = res.body.offers.find(
      (o: { product: { title: string } }) => o.product.title === "Lumo Home smart speaker",
    );
    expect(speaker).toMatchObject({ state: "out_of_stock", variant: { name: "Sage" } });
  });

  it("searches the catalog by name, brand or barcode, marking what the store already sells", async () => {
    const byName = await get("/api/seller/offers/catalog?q=orra 9");
    const orra = byName.body.products.find((p: { slug: string }) => p.slug === "orra-9");
    const coral = orra.variants.find((v: { name: string }) => v.name === "256 GB, Coral");
    expect(coral.mine).toEqual([{ condition: "new" }]);

    const byBrand = await get("/api/seller/offers/catalog?q=halden");
    expect(byBrand.body.products.every((p: { brand: string }) => p.brand === "Halden")).toBe(true);

    await Variant.updateOne({ sku: "ORRA-8-128GB-BLACK" }, { barcode: "0123456789012" });
    const byCode = await get("/api/seller/offers/catalog?q=0123456789012");
    expect(byCode.body.products.map((p: { slug: string }) => p.slug)).toEqual(["orra-8"]);
    expect((await get("/api/seller/offers/catalog?q=a")).status).toBe(400);
  });

  it("adds an offer once per version and condition; a used one needs a grade", async () => {
    const variant = (await Variant.findOne({ sku: "ORRA-8-128GB-BLACK" }).orFail())._id;
    const add = (body: object) =>
      send("post", "/api/seller/offers", {
        variant,
        priceCents: 27900,
        stock: 4,
        handlingDays: 1,
        ...body,
      });
    const used = await add({ condition: "used", priceCents: 17000 });
    expect(used.body.error.fields.grade).toBeDefined();
    const added = await add({ condition: "new" });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    expect(added.body).toMatchObject({
      condition: "new",
      state: "active",
      variant: { name: "128 GB, Black" },
    });
    expect((await add({ condition: "new" })).body.error.code).toBe("offer_exists");
    const note = await add({
      condition: "used",
      grade: "good",
      priceCents: 17000,
      note: "Light marks",
    });
    expect(note.body).toMatchObject({ grade: "good", note: "Light marks" });
    // Made new, it would be a second new offer of the version
    const clash = await send("patch", `/api/seller/offers/${note.body.id}`, { condition: "new" });
    expect(clash.body.error.code).toBe("offer_exists");
  });

  it("edits price, stock and pause, and keeps the price history", async () => {
    const offer = await Offer.findOne({ store: karimi, stock: 0 }).orFail();
    const variant = await Variant.findById(offer.variant).orFail();
    const points = () => PricePoint.countDocuments({ product: variant.product });
    const before = await points();
    const res = await send("patch", `/api/seller/offers/${offer._id}`, {
      stock: 5,
      priceCents: 12500,
    });
    expect(res.body).toMatchObject({ stock: 5, priceCents: 12500, state: "active" });
    expect(await points()).toBe(before + 1);
    const paused = await send("patch", `/api/seller/offers/${offer._id}`, { paused: true });
    expect(paused.body.state).toBe("paused");
    expect(
      (await send("patch", `/api/seller/offers/${offer._id}`, { paused: true }, omarHaddad)).status,
    ).toBe(404);
    const wrong = await send("patch", `/api/seller/offers/${offer._id}`, { compareAtCents: 100 });
    expect(wrong.body.error.fields.compareAtCents).toBeDefined();
  });

  it("alerts people who saved the product when its best price drops (8.5)", async () => {
    const halden = await Product.findOne({ slug: "halden-s-smartwatch-44-mm" }).orFail();
    await List.create({
      user: ali,
      name: "Favorites",
      isDefault: true,
      items: [{ product: halden._id, addedInStock: true, addedAt: new Date() }],
    });
    const variant = await Variant.findOne({
      product: halden._id,
      "axes.colour": "midnight",
    }).orFail();
    const offer = await Offer.findOne({ store: karimi, variant: variant._id }).orFail();
    const drops = () => Notification.find({ user: ali, kind: "price_drop" }).lean();

    // $209 → $205: TechHaus still has the best price, $199
    await send("patch", `/api/seller/offers/${offer._id}`, { priceCents: 20500 });
    expect(await drops()).toHaveLength(0);
    await send("patch", `/api/seller/offers/${offer._id}`, { priceCents: 18900 });
    const [drop] = await drops();
    expect(drop).toMatchObject({
      category: "price_drops",
      link: "/p/halden-s-smartwatch-44-mm",
      data: {
        item: "Halden S smartwatch, 44 mm",
        condition: "new",
        fromCents: 19900,
        toCents: 18900,
      },
    });
    await send("patch", `/api/seller/offers/${offer._id}`, { priceCents: 19500 });
    expect(await drops()).toHaveLength(1);
  });
});

describe("/api/seller/products (8.6)", () => {
  let body: Record<string, unknown>;
  beforeAll(async () => {
    const category = await Category.findOne({ slug: "smartphones" }).orFail();
    const type = await ProductType.findById(category.productType).orFail();
    const values: Record<string, string | number> = {};
    const versions: Record<string, string[]> = {};
    for (const f of type.fields.filter((f) => !f.removed)) {
      if (f.axis) versions[f.key] = f.choices!.slice(0, 2).map((c) => c.key);
      else if (f.kind === "number") values[f.key] = 5000;
      else if (f.kind === "choice") values[f.key] = f.choices![0]!.key;
      else values[f.key] = "Something";
    }
    body = {
      category: "smartphones",
      brand: "nova",
      title: "Nova X12 Pro Mini",
      photos: [blobUrl(String(sara))],
      values,
      versions,
    };
  });

  it("checks the category's fields", async () => {
    const res = await send("post", "/api/seller/products", { ...body, values: {}, versions: {} });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).some((k) => k.startsWith("versions."))).toBe(true);
    const bad = await send("post", "/api/seller/products", { ...body, category: "nope" });
    expect(bad.body.error.fields.category).toBeDefined();
    const photo = await send("post", "/api/seller/products", {
      ...body,
      photos: [blobUrl(String(ali))],
    });
    expect(photo.body.error.fields.photos).toBeDefined();
  });

  it("submits it pending with every version and likely duplicates, then auto-approval makes it live", async () => {
    const res = await send("post", "/api/seller/products", body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.status).toBe("pending");
    expect(res.body.versions).toBeGreaterThanOrEqual(2);
    expect(res.body.duplicates).toBeGreaterThan(0); // the Nova X12 Pro, same brand
    const product = await Product.findOne({ slug: res.body.slug }).orFail();
    expect(await Variant.countDocuments({ product: product._id })).toBe(res.body.versions);

    const list = await get("/api/seller/products");
    expect(list.body.products[0]).toMatchObject({ slug: product.slug, status: "pending" });

    const job = { kind: "product" as const, id: String(product._id), from: "pending", to: "live" };
    expect(await advance(job)).toBe("moved");
    expect((await Product.findById(product._id).orFail()).status).toBe("live");
    expect(await Notification.exists({ user: sara, kind: "product_live" })).toBeTruthy();
    expect(await advance(job)).toBe("repeat");
  });
});

describe("POST /api/requests/category (8.7)", () => {
  it("waits for an admin: it is never auto-processed", async () => {
    const res = await send("post", "/api/requests/category", {
      name: "Smart rings",
      parent: "wearables",
      note: "Rings that track sleep and steps",
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body).toMatchObject({ status: "pending", parent: "wearables" });
    expect(Object.keys(ITEMS)).not.toContain("category_request");
    expect((await CategoryRequest.findById(res.body.id).orFail()).status).toBe("pending");

    expect(
      (await send("post", "/api/requests/category", { name: "X", note: "Rings" })).status,
    ).toBe(400);
    const parent = await send("post", "/api/requests/category", {
      name: "Rings",
      parent: "nope",
      note: "Rings",
    });
    expect(parent.body.error.fields.parent).toBeDefined();
    expect(
      (await send("post", "/api/requests/category", { name: "Rings", note: "Rings" }, ali)).status,
    ).toBe(403);
  });
});

describe("/api/seller/wallet (8.9)", () => {
  it("shows balances and each sale's breakdown", async () => {
    const res = await get("/api/seller/wallet");
    expect(res.status).toBe(200);
    const states = res.body.sales.map((s: { state: string }) => s.state);
    expect(states.filter((s: string) => s === "available")).toHaveLength(5);
    const sale = res.body.sales[0];
    expect(sale.netCents).toBe(sale.itemsTotalCents - sale.commissionCents + sale.shippingCents);
    expect(res.body.withdrawals).toEqual([]);
  });

  it("pays out $20 or more up to the available balance, on its own", async () => {
    const wallet = () => Wallet.findOne({ kind: "seller", owner: karimi }).orFail();
    const available = (await wallet()).availableCents;
    const withdraw = (amountCents: number) =>
      send("post", "/api/seller/wallet/withdrawals", { amountCents });

    expect((await withdraw(1999)).status).toBe(400);
    expect((await withdraw(available + 1)).body.error.code).toBe("insufficient_funds");
    const res = await withdraw(2500);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("pending");
    expect((await wallet()).availableCents).toBe(available - 2500);

    const job = { kind: "withdrawal" as const, id: res.body.id, from: "pending", to: "paid_out" };
    expect(await advance(job)).toBe("moved");
    expect(await Notification.exists({ user: sara, kind: "withdrawal_paid" })).toBeTruthy();
    const after = await get("/api/seller/wallet");
    expect(after.body.paidOutThisYearCents).toBe(2500);
    expect(after.body.withdrawals[0]).toMatchObject({
      status: "paid_out",
      paidOutAt: expect.any(String),
    });
  });
});
