import mongoose, { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { signUp } from "../../test/engagement.js";
import { MAX_VISITS, recordVisit, Visit, VISIT_DAYS } from "./visits.js";

useTestDb();
const app = createApp();
const NOVA = "iphone-16-pro";
const BULB = "xiaomi-smart-led-bulb-2-pack";

let sara: Awaited<ReturnType<typeof signUp>>;
beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  sara = await signUp(app, "sara@example.com", "Sara Karimi");
}, 180_000);

describe("recordVisit", () => {
  const user = new Types.ObjectId();
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 23, 10, minute));

  it("keeps one visit per product, moved to the top by a new view", async () => {
    const [a, b] = [new Types.ObjectId(), new Types.ObjectId()];
    await recordVisit(user, a, at(0));
    await recordVisit(user, b, at(1));
    await recordVisit(user, a, at(2));
    const visits = await Visit.find({ user }).sort({ viewedAt: -1 });
    expect(visits.map((v) => [String(v.product), v.viewedAt])).toEqual([
      [String(a), at(2)],
      [String(b), at(1)],
    ]);
  });

  it("keeps the 50 newest", async () => {
    await Visit.deleteMany({ user });
    const products = Array.from({ length: MAX_VISITS + 2 }, () => new Types.ObjectId());
    for (const [i, product] of products.entries()) await recordVisit(user, product, at(i));
    const kept = await Visit.find({ user }).distinct("product");
    expect(kept).toHaveLength(MAX_VISITS);
    expect(kept.map(String)).not.toContain(String(products[0]));
    expect(kept.map(String)).not.toContain(String(products[1]));
  });

  it("is removed by MongoDB 30 days after the view", async () => {
    const indexes = await mongoose.connection.collection("visits").indexes();
    expect(indexes.find((i) => i.key.viewedAt === 1)?.expireAfterSeconds).toBe(
      VISIT_DAYS * 24 * 60 * 60,
    );
  });
});

describe("/api/visits", () => {
  const open = (slug: string, cookie?: string) => {
    const req = request(app).get(`/api/products/${slug}`);
    return cookie ? req.set("Cookie", cookie) : req;
  };
  const list = () => request(app).get("/api/visits").set("Cookie", sara.cookie);
  const slugs = (res: request.Response) =>
    res.body.visits.map((v: { product: { slug: string } }) => v.product.slug);

  it("is 401 without sign-in, and a guest's view is not kept", async () => {
    expect((await request(app).get("/api/visits")).status).toBe(401);
    const before = await Visit.countDocuments();
    expect((await open(NOVA)).status).toBe(200);
    expect(await Visit.countDocuments()).toBe(before);
  });

  it("lists signed-in views newest first, once per product", async () => {
    await open(NOVA, sara.cookie);
    await open(BULB, sara.cookie);
    await open(NOVA, sara.cookie);
    const res = await list();
    expect(res.status).toBe(200);
    expect(slugs(res)).toEqual([NOVA, BULB]);
    expect(res.body.visits[0].viewedAt).toEqual(expect.any(String));
  });

  it("clears one, then all", async () => {
    const one = await request(app).delete(`/api/visits/${NOVA}`).set("Cookie", sara.cookie);
    expect(one.status).toBe(204);
    expect(slugs(await list())).toEqual([BULB]);
    const all = await request(app).delete("/api/visits").set("Cookie", sara.cookie);
    expect(all.status).toBe(204);
    expect(slugs(await list())).toEqual([]);
  });
});

describe("POST /api/visits", () => {
  const merge = (visits: object[], cookie?: string) => {
    const req = request(app).post("/api/visits");
    return (cookie ? req.set("Cookie", cookie) : req).send({ visits });
  };

  it("adds a guest's visits at sign-in, keeping each product's latest view", async () => {
    expect((await merge([])).status).toBe(401);
    const now = Date.now();
    const iso = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
    await request(app).get(`/api/products/${NOVA}`).set("Cookie", sara.cookie);

    const res = await merge(
      [
        { product: BULB, viewedAt: iso(5) },
        { product: NOVA, viewedAt: iso(60 * 24) },
        { product: "no-such-product", viewedAt: iso(1) },
        { product: "iphone-16-pro", viewedAt: iso(60 * 24 * 40) },
      ],
      sara.cookie,
    );
    expect(res.status).toBe(204);
    const visits = (await request(app).get("/api/visits").set("Cookie", sara.cookie)).body.visits;
    // The Nova's newer signed-in view stays on top
    expect(visits.map((v: { product: { slug: string } }) => v.product.slug)).toEqual([NOVA, BULB]);
    expect(Date.parse(visits[0].viewedAt)).toBeGreaterThan(now - 60_000);
  });

  it("refuses more than 50", async () => {
    const many = Array.from({ length: MAX_VISITS + 1 }, () => ({
      product: NOVA,
      viewedAt: new Date().toISOString(),
    }));
    expect((await merge(many, sara.cookie)).status).toBe(400);
  });
});

describe("GET /api/products?slug=", () => {
  it("lists those products in the order given", async () => {
    const res = await request(app).get(`/api/products?slug=${BULB}&slug=nope&slug=${NOVA}`);
    expect(res.status).toBe(200);
    expect(res.body.products.map((p: { slug: string }) => p.slug)).toEqual([BULB, NOVA]);
  });
});
