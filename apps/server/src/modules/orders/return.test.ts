import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { Order, Package, type PackageStatus } from "./order.model.js";

useTestDb();
const app = createApp();
const DAY = 24 * 60 * 60 * 1000;

async function signUp(email: string) {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara", email, password: "correct horse battery" });
  return {
    cookie: (res.headers["set-cookie"] as unknown as string[])
      .map((c) => c.split(";")[0])
      .join("; "),
    id: res.body.user.id as string,
  };
}

let sara: Awaited<ReturnType<typeof signUp>>;
let other: Awaited<ReturnType<typeof signUp>>;
let n = 10000;

/** A one-package order of Sara's, delivered `daysAgo` days ago (or in another status). */
async function makePackage(daysAgo: number, status: PackageStatus = "delivered", user = sara.id) {
  const order = await Order.create({
    number: `SA-${++n}`,
    user,
    itemsTotalCents: 15400,
    shippingCents: 500,
    totalCents: 15900,
    walletCents: 15900,
    cardCents: 0,
  });
  const deliveredAt = new Date(Date.now() - daysAgo * DAY);
  const pkg = await Package.create({
    order: order._id,
    user,
    store: new Types.ObjectId(),
    storeSnapshot: { name: "SecondLife", slug: "secondlife", isPlatform: false },
    items: [
      { offer: new Types.ObjectId(), title: "Aurel headphones", priceCents: 15400, quantity: 1 },
    ],
    itemsTotalCents: 15400,
    shippingCents: 500,
    discountShareCents: 0,
    commissionPercent: 10,
    commissionCents: 1540,
    status,
    history: [{ status: "paid", at: new Date() }],
    ...(status === "delivered" && { deliveredAt }),
  });
  return { id: String(pkg._id), number: order.number };
}

const ask = (id: string, body: object, cookie = sara.cookie) =>
  request(app).post(`/api/packages/${id}/return`).set("Cookie", cookie).send(body);
const photo = (user: string) =>
  `https://abc123.public.blob.vercel-storage.com/uploads/${user}/image-x1.jpg`;

beforeAll(async () => {
  sara = await signUp("sara@example.com");
  other = await signUp("other@example.com");
});

beforeEach(async () => {
  await Promise.all([Order.deleteMany({}), Package.deleteMany({})]);
});

describe("POST /api/packages/:id/return", () => {
  it("is 401 without sign-in", async () => {
    const { id } = await makePackage(1);
    expect((await request(app).post(`/api/packages/${id}/return`).send({})).status).toBe(401);
  });

  it("opens a return request within 7 days of delivery", async () => {
    const { id, number } = await makePackage(6.9);
    const res = await ask(id, {
      reason: "damaged",
      details: "  Cracked band  ",
      photos: [photo(sara.id)],
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      reason: "damaged",
      details: "Cracked band",
      photos: [photo(sara.id)],
    });

    const pkg = await Package.findById(id).orFail();
    expect(pkg.status).toBe("return_requested");
    expect(pkg.history.map((h) => h.status)).toEqual(["paid", "return_requested"]);

    const order = await request(app).get(`/api/orders/${number}`).set("Cookie", sara.cookie);
    expect(order.body.status).toBe("return_requested");
    expect(order.body.packages[0]).toMatchObject({
      status: "return_requested",
      returnRequest: { reason: "damaged", photos: [photo(sara.id)] },
    });
  });

  it("works without details or photos", async () => {
    const { id } = await makePackage(0);
    const res = await ask(id, { reason: "changed_mind" });
    expect(res.status).toBe(200);
    expect(res.body.photos).toEqual([]);
  });

  it("is refused once 7 days have passed since delivery", async () => {
    const { id } = await makePackage(7.01);
    const res = await ask(id, { reason: "changed_mind" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("not_returnable");
    expect((await Package.findById(id).orFail()).status).toBe("delivered");
  });

  it.each<PackageStatus>(["paid", "checking", "sending", "cancelled", "returned"])(
    "is refused while %s",
    async (status) => {
      const { id } = await makePackage(1, status);
      expect((await ask(id, { reason: "wrong_item" })).status).toBe(409);
    },
  );

  it("is refused a second time", async () => {
    const { id } = await makePackage(1);
    expect((await ask(id, { reason: "wrong_item" })).status).toBe(200);
    expect((await ask(id, { reason: "wrong_item" })).status).toBe(409);
  });

  it("is 404 for another buyer's package", async () => {
    const { id } = await makePackage(1);
    expect((await ask(id, { reason: "wrong_item" }, other.cookie)).status).toBe(404);
    expect((await ask(String(new Types.ObjectId()), { reason: "wrong_item" })).status).toBe(404);
  });

  it("checks the reason and photos", async () => {
    const { id } = await makePackage(1);
    const bad = async (body: object) => (await ask(id, body)).body.error.fields;
    expect(await bad({ reason: "bored" })).toHaveProperty("reason");
    expect(await bad({ reason: "damaged", photos: Array(4).fill(photo(sara.id)) })).toHaveProperty(
      "photos",
    );
    expect(
      await bad({ reason: "damaged", photos: ["https://example.com/uploads/x.jpg"] }),
    ).toHaveProperty("photos.0");
    expect(await bad({ reason: "damaged", photos: [photo(other.id)] })).toHaveProperty("photos");
    expect((await Package.findById(id).orFail()).status).toBe("delivered");
  });
});
