import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { useTestDb } from "../../test/db.js";
import { blobUrl, makePackage, objectId, offersOf, signUp } from "../../test/engagement.js";
import { Product } from "../catalog/product.model.js";
import { Store } from "../stores/store.model.js";
import { Report } from "../votes/vote.model.js";
import { summarize, tally } from "./ratings.js";
import { Review } from "./review.model.js";

useTestDb();
const app = createApp();
const NOVA = "iphone-16-pro";

let sara: Awaited<ReturnType<typeof signUp>>;
let ali: Awaited<ReturnType<typeof signUp>>;
beforeAll(async () => {
  await seedAccounts({ name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" });
  await seedCatalog();
  sara = await signUp(app, "sara@example.com", "Sara Karimi");
  ali = await signUp(app, "ali@example.com", "Ali Hassan");
}, 180_000);

const write = (body: object, cookie = sara.cookie) =>
  request(app).post("/api/reviews").set("Cookie", cookie).send(body);
const content = {
  stars: 5,
  title: "Best camera I have had",
  text: "Photos at night are sharp and the zoom is genuinely useful.",
  pros: ["Camera", "Battery"],
  cons: ["No charger"],
  recommend: true,
};
const totals = async () => {
  const product = await Product.findOne({ slug: NOVA }).orFail();
  const store = await Store.findOne({ slug: "techhaus" }).orFail();
  return { product, store };
};

describe("POST /api/reviews", () => {
  it("is 401 without sign-in", async () => {
    expect((await request(app).post("/api/reviews").send(content)).status).toBe(401);
  });

  it("lets only the buyer review, and only once it is delivered", async () => {
    const offers = await offersOf(NOVA, "techhaus");
    const sent = await makePackage(sara.id, NOVA, offers.slice(0, 1), false);
    const line = { package: String(sent._id), offer: String(offers[0]!._id) };

    const early = await write({ ...line, ...content });
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe("not_delivered");
    expect((await write({ ...line, ...content }, ali.cookie)).status).toBe(404);
    expect((await write({ ...line, offer: objectId(), ...content })).status).toBe(404);
  });

  it("refuses photos that are not the buyer's uploads", async () => {
    const offers = await offersOf(NOVA, "techhaus");
    const pkg = await makePackage(sara.id, NOVA, offers.slice(0, 1));
    const res = await write({
      package: String(pkg._id),
      offer: String(offers[0]!._id),
      ...content,
      photos: [blobUrl(ali.id)],
    });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty("photos");
  });

  it("stores a review once per order line and adds it to the totals", async () => {
    const before = await totals();
    const offers = await offersOf(NOVA, "techhaus");
    const pkg = await makePackage(sara.id, NOVA, offers.slice(0, 2));
    const first = { package: String(pkg._id), offer: String(offers[0]!._id) };

    const res = await write({ ...first, ...content, photos: [blobUrl(sara.id)] });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      author: "Sara K.",
      stars: 5,
      pros: ["Camera", "Battery"],
      product: { slug: NOVA, title: "iPhone 16 Pro" },
      options: [{ label: "Storage", value: "256 GB" }],
      condition: "new",
      store: { name: "TechHaus", slug: "techhaus" },
      likes: 0,
      dislikes: 0,
    });

    const again = await write({ ...first, ...content, stars: 1 });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("already_reviewed");
    // The package's other line is a line of its own.
    const second = await write({ ...first, offer: String(offers[1]!._id), ...content, stars: 3 });
    expect(second.status).toBe(201);

    const after = await totals();
    expect(after.product.ratingCount).toBe(before.product.ratingCount + 2);
    expect(after.product.stars[4]).toBe(before.product.stars[4]! + 1);
    expect(after.product.stars[2]).toBe(before.product.stars[2]! + 1);
    expect(after.product.recommendYes).toBe(before.product.recommendYes + 2);
    expect(after.store.ratingCount).toBe(before.store.ratingCount + 2);
  });
});

describe("GET /api/reviews/to-review", () => {
  it("is 401 without sign-in", async () => {
    expect((await request(app).get("/api/reviews/to-review")).status).toBe(401);
  });

  it("lists delivered lines that have no review yet", async () => {
    const offers = await offersOf(NOVA, "techhaus");
    const pkg = await makePackage(ali.id, NOVA, offers.slice(0, 2));
    await makePackage(ali.id, NOVA, offers.slice(0, 1), false);
    const list = () =>
      request(app).get(`/api/reviews/to-review?product=${NOVA}`).set("Cookie", ali.cookie);

    const before = await list();
    expect(before.status).toBe(200);
    expect(before.body.lines).toHaveLength(2);
    expect(before.body.lines[0]).toMatchObject({
      package: String(pkg._id),
      productSlug: NOVA,
      store: { name: "TechHaus" },
    });
    expect(before.body.lines[0].orderNumber).toMatch(/^SA-/);

    const line = { package: String(pkg._id), offer: String(offers[0]!._id) };
    expect((await write({ ...line, ...content }, ali.cookie)).status).toBe(201);
    const after = await list();
    expect(after.body.lines.map((l: { offer: string }) => l.offer)).toEqual([
      String(offers[1]!._id),
    ]);
    const other = await request(app)
      .get("/api/reviews/to-review?product=nope")
      .set("Cookie", ali.cookie);
    expect(other.body.lines).toEqual([]);
    // Leaves the other tests' totals as they expect them.
    const added = await Review.findOneAndDelete({ package: pkg._id }).orFail();
    await tally(added, -1);
  });
});

describe("summarize", () => {
  it("gives the average, the bars five stars first and the recommend share", () => {
    expect(summarize({ stars: [1, 0, 1, 0, 2], recommendYes: 3, recommendCount: 4 })).toEqual({
      average: 3.5,
      count: 4,
      bars: [
        { stars: 5, count: 2, percent: 50 },
        { stars: 4, count: 0, percent: 0 },
        { stars: 3, count: 1, percent: 25 },
        { stars: 2, count: 0, percent: 0 },
        { stars: 1, count: 1, percent: 25 },
      ],
      recommendPercent: 75,
    });
    expect(summarize({}).average).toBe(0);
  });

  it("matches the product page for the seeded Nova: 4.7 from 2,148, 89% recommend", async () => {
    const res = await request(app).get(`/api/reviews?product=${NOVA}&stars=1`);
    const { product } = await totals();
    // The tests above added two reviews.
    expect(res.body.summary.count).toBe(product.ratingCount);
    expect(res.body.summary).toMatchObject({ average: 4.7, recommendPercent: 89 });
    expect(res.body.summary.bars[0].percent).toBe(78);
  });
});

describe("GET /api/reviews", () => {
  it("sorts and filters by stars and photos", async () => {
    const lowest = await request(app).get(`/api/reviews?product=${NOVA}&sort=lowest`);
    expect(lowest.status).toBe(200);
    expect(lowest.body.reviews.map((r: { stars: number }) => r.stars)).toEqual([3, 5]);
    const fives = await request(app).get(`/api/reviews?product=${NOVA}&stars=5`);
    expect(fives.body.total).toBe(1);
    const photos = await request(app).get(`/api/reviews?product=${NOVA}&photos=true`);
    expect(photos.body.reviews).toHaveLength(1);
    expect(photos.body.reviews[0].photos).toHaveLength(1);
    const used = await request(app).get(`/api/reviews?product=${NOVA}&condition=used`);
    expect(used.body.total).toBe(0);
    const fresh = await request(app).get(`/api/reviews?product=${NOVA}&condition=new`);
    expect(fresh.body.total).toBe(2);
  });

  it("is 404 for a product that is not live", async () => {
    expect((await request(app).get("/api/reviews?product=nope")).status).toBe(404);
  });
});

describe("votes and reports on reviews", () => {
  const vote = (id: string, value: string, cookie = ali.cookie) =>
    request(app).put(`/api/reviews/${id}/vote`).set("Cookie", cookie).send({ value });

  it("keeps one vote per user, which can change", async () => {
    const id = String((await Review.findOne({ stars: 5 }).orFail())._id);
    expect((await vote(id, "like")).body).toEqual({ likes: 1, dislikes: 0, myVote: "like" });
    expect((await vote(id, "like")).body).toEqual({ likes: 1, dislikes: 0, myVote: "like" });
    expect((await vote(id, "dislike")).body).toEqual({ likes: 0, dislikes: 1, myVote: "dislike" });
    await vote(id, "like", sara.cookie);
    const list = await request(app).get(`/api/reviews?product=${NOVA}`).set("Cookie", ali.cookie);
    expect(list.body.reviews.find((r: { id: string }) => r.id === id)).toMatchObject({
      likes: 1,
      dislikes: 1,
      myVote: "dislike",
    });
    expect((await vote(id, "none")).body).toEqual({ likes: 1, dislikes: 0 });
    const helpful = await request(app).get(`/api/reviews?product=${NOVA}&sort=helpful`);
    expect(helpful.body.reviews[0].id).toBe(id);
  });

  it("files one report per user", async () => {
    const id = String((await Review.findOne({ stars: 3 }).orFail())._id);
    const reportIt = () =>
      request(app).post(`/api/reviews/${id}/report`).set("Cookie", ali.cookie).send({});
    expect((await reportIt()).status).toBe(204);
    expect((await reportIt()).status).toBe(204);
    expect(await Report.countDocuments({ target: id })).toBe(1);
  });

  it("takes a hidden review out of the lists, votes and reports", async () => {
    const hidden = await Review.findOneAndUpdate({ stars: 3 }, { hidden: true }).orFail();
    const id = String(hidden._id);
    const list = await request(app).get(`/api/reviews?product=${NOVA}`);
    expect(list.body.reviews.map((r: { id: string }) => r.id)).not.toContain(id);
    expect(list.body.total).toBe(1);
    expect((await vote(id, "like")).status).toBe(404);
    const reported = await request(app)
      .post(`/api/reviews/${id}/report`)
      .set("Cookie", ali.cookie)
      .send({});
    expect(reported.status).toBe(404);
    await Review.updateOne({ _id: id }, { hidden: false });
  });
});

describe("GET /api/stores/:slug/reviews", () => {
  it("gives TechHaus's breakdown, happy buyers and cancel rate with its reviews", async () => {
    const res = await request(app).get("/api/stores/techhaus/reviews?sort=highest");
    expect(res.status).toBe(200);
    // 2,316 seeded ratings and the two reviews above.
    expect(res.body.summary).toMatchObject({
      average: 4.8,
      count: 2318,
      happyPercent: 96,
      cancelPercent: 0.4,
    });
    expect(res.body.summary.bars.map((b: { percent: number }) => b.percent)).toEqual([
      84, 11, 3, 1, 1,
    ]);
    expect(res.body.reviews.map((r: { stars: number }) => r.stars)).toEqual([5, 3]);
    expect(res.body.reviews[0].product).toMatchObject({ slug: NOVA, title: "iPhone 16 Pro" });
    const store = await Store.findOne({ slug: "techhaus" }).orFail();
    expect([store.rating, store.ratingCount, store.happyPercent]).toEqual([4.8, 2318, 96]);
  });

  it("is 404 for an unknown store", async () => {
    expect((await request(app).get("/api/stores/nope/reviews")).status).toBe(404);
  });
});

describe("your own reviews", () => {
  let dan: Awaited<ReturnType<typeof signUp>>;
  let id = "";
  beforeAll(async () => {
    dan = await signUp(app, "dan@example.com", "Dan Brook");
    const offers = await offersOf(NOVA, "techhaus");
    const pkg = await makePackage(dan.id, NOVA, offers.slice(0, 1));
    const res = await write(
      { package: String(pkg._id), offer: String(offers[0]!._id), ...content },
      dan.cookie,
    );
    id = res.body.id;
  });

  it("lists only your reviews, with the product's picture", async () => {
    expect((await request(app).get("/api/reviews/mine")).status).toBe(401);
    const res = await request(app).get("/api/reviews/mine").set("Cookie", dan.cookie);
    expect(res.status).toBe(200);
    expect(res.body.reviews).toHaveLength(1);
    expect(res.body.reviews[0]).toMatchObject({ id, author: "Dan B.", product: { slug: NOVA } });
    expect(res.body.reviews[0].product.image).toBeTruthy();
  });

  it("edits a review and moves its stars and recommend in the totals", async () => {
    const before = await totals();
    const edit = { ...content, stars: 2, title: "Changed my mind", recommend: false };
    expect((await request(app).put(`/api/reviews/${id}`).send(edit)).status).toBe(401);
    const other = await request(app)
      .put(`/api/reviews/${id}`)
      .set("Cookie", sara.cookie)
      .send(edit);
    expect(other.status).toBe(404);

    const res = await request(app).put(`/api/reviews/${id}`).set("Cookie", dan.cookie).send(edit);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ stars: 2, title: "Changed my mind", recommend: false });
    const after = await totals();
    expect(after.product.ratingCount).toBe(before.product.ratingCount);
    expect(after.product.stars[4]).toBe(before.product.stars[4]! - 1);
    expect(after.product.stars[1]).toBe(before.product.stars[1]! + 1);
    expect(after.product.recommendYes).toBe(before.product.recommendYes - 1);
    expect(after.product.recommendCount).toBe(before.product.recommendCount);
    expect(after.store.stars[1]).toBe(before.store.stars[1]! + 1);
  });

  it("deletes a review and takes it out of the totals", async () => {
    const before = await totals();
    expect(
      (await request(app).delete(`/api/reviews/${id}`).set("Cookie", sara.cookie)).status,
    ).toBe(404);
    const res = await request(app).delete(`/api/reviews/${id}`).set("Cookie", dan.cookie);
    expect(res.status).toBe(204);
    expect(await Review.exists({ _id: id })).toBeNull();
    const after = await totals();
    expect(after.product.ratingCount).toBe(before.product.ratingCount - 1);
    expect(after.store.ratingCount).toBe(before.store.ratingCount - 1);
    const mine = await request(app).get("/api/reviews/mine").set("Cookie", dan.cookie);
    expect(mine.body.reviews).toEqual([]);
  });
});
