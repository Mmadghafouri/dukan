import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { Order, Package, type PackageStatus } from "./order.model.js";
import { orderStatus } from "./orders.routes.js";

useTestDb();
const app = createApp();

describe("orderStatus", () => {
  it.each<[PackageStatus[], string]>([
    [["paid", "paid"], "paid"],
    [["paid", "sending"], "paid"],
    [["checking", "sending"], "checking"],
    [["sending", "sending", "cancelled"], "sending"],
    [["delivered", "sending"], "partly_delivered"],
    [["returned", "checking"], "partly_delivered"],
    [["delivered", "delivered", "cancelled"], "delivered"],
    [["delivered", "returned"], "delivered"],
    [["returned", "cancelled"], "returned"],
    [["cancelled", "cancelled"], "cancelled"],
    [["return_requested", "delivered", "sending"], "return_requested"],
    [["return_requested", "cancelled"], "return_requested"],
  ])("%j is %s", (statuses, expected) => {
    expect(orderStatus(statuses)).toBe(expected);
  });
});

async function signUp(email: string) {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara", email, password: "correct horse battery" });
  return {
    cookie: (res.headers["set-cookie"] as unknown as string[])
      .map((c) => c.split(";")[0])
      .join("; "),
    id: new Types.ObjectId(res.body.user.id as string),
  };
}

async function makeOrder(user: Types.ObjectId, number: string, statuses: PackageStatus[]) {
  const order = await Order.create({
    number,
    user,
    address: { label: "home", fullName: "Sara Karimi", city: "Erbil", country: "Iraq" },
    discount: { code: "SAVE10", cents: 1000 },
    itemsTotalCents: 20000,
    shippingCents: 500,
    totalCents: 19500,
    walletCents: 9500,
    cardCents: 10000,
  });
  await Package.create(
    statuses.map((status, i) => ({
      order: order._id,
      user,
      store: new Types.ObjectId(),
      storeSnapshot: { name: `Store ${i}`, slug: `store-${i}`, isPlatform: false },
      items: [
        { offer: new Types.ObjectId(), title: "iPhone 16 Pro", priceCents: 10000, quantity: 1 },
      ],
      itemsTotalCents: 10000,
      shippingCents: i === 0 ? 500 : 0,
      discountShareCents: 500,
      commissionPercent: 10,
      commissionCents: 1000,
      status,
      history: [
        { status: "paid", at: new Date() },
        ...(status === "paid" ? [] : [{ status, at: new Date() }]),
      ],
    })),
  );
}

let sara: Awaited<ReturnType<typeof signUp>>;

beforeAll(async () => {
  sara = await signUp("sara@example.com");
  const other = await signUp("other@example.com");
  await makeOrder(sara.id, "SA-10001", ["delivered", "sending"]);
  await makeOrder(sara.id, "SA-10002", ["paid", "cancelled"]);
  await makeOrder(other.id, "SA-10003", ["paid"]);
});

const get = (path: string) => request(app).get(path).set("Cookie", sara.cookie);

describe("GET /api/orders", () => {
  it("is 401 without sign-in", async () => {
    expect((await request(app).get("/api/orders")).status).toBe(401);
    expect((await request(app).get("/api/orders/SA-10001")).status).toBe(401);
  });

  it("lists the buyer's own orders, newest first, with the worked-out status", async () => {
    const res = await get("/api/orders");
    expect(res.status).toBe(200);
    expect(
      res.body.orders.map((o: { number: string; status: string }) => [o.number, o.status]),
    ).toEqual([
      ["SA-10002", "paid"],
      ["SA-10001", "partly_delivered"],
    ]);
  });

  it("filters by the worked-out status", async () => {
    const res = await get("/api/orders?status=partly_delivered");
    expect(res.body.orders.map((o: { number: string }) => o.number)).toEqual(["SA-10001"]);
    expect((await get("/api/orders?status=delivered")).body.orders).toEqual([]);
    expect((await get("/api/orders?status=lost")).status).toBe(400);
  });
});

describe("GET /api/orders/:number", () => {
  it("gives packages, their history and the invoice data", async () => {
    const res = await get("/api/orders/SA-10001");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      number: "SA-10001",
      invoiceNumber: "INV-10001",
      status: "partly_delivered",
      address: { fullName: "Sara Karimi", city: "Erbil" },
      discount: { code: "SAVE10", cents: 1000 },
      totalCents: 19500,
      walletCents: 9500,
      cardCents: 10000,
    });
    expect(res.body.packages).toHaveLength(2);
    expect(res.body.packages[0]).toMatchObject({
      store: { name: "Store 0" },
      status: "delivered",
      totalCents: 10000,
      items: [{ title: "iPhone 16 Pro", priceCents: 10000, quantity: 1 }],
    });
    expect(res.body.packages[0].history.map((h: { status: string }) => h.status)).toEqual([
      "paid",
      "delivered",
    ]);
    expect(res.body.packages[0]).not.toHaveProperty("commissionCents");
  });

  it("is 404 for someone else's order and 400 for a bad number", async () => {
    expect((await get("/api/orders/SA-10003")).status).toBe(404);
    expect((await get("/api/orders/SA-99999")).status).toBe(404);
    expect((await get("/api/orders/nope")).status).toBe(400);
  });
});
