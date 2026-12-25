import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { createPayment } from "../../lib/mockgateway.js";
import { useTestDb } from "../../test/db.js";
import { confirm, mockPayment } from "../../test/gateway.js";
import { LedgerEntry } from "./ledger.model.js";
import { Wallet } from "./wallet.model.js";

vi.mock("../../lib/mockgateway.js");
useTestDb({ replSet: true });
const app = createApp();

let cookie = "";
let userId = "";

beforeAll(async () => {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara", email: "sara@example.com", password: "correct horse battery" });
  cookie = (res.headers["set-cookie"] as unknown as string[])
    .map((c) => c.split(";")[0])
    .join("; ");
  userId = res.body.user.id;
});

beforeEach(async () => {
  await Wallet.deleteMany({});
  await LedgerEntry.deleteMany({});
});

const wallet = () => request(app).get("/api/wallet").set("Cookie", cookie);
const succeeded = (id: string, cents: number, metadata: object = { purpose: "deposit", userId }) =>
  confirm(app, cookie, { id, amount: cents, metadata: metadata as Record<string, string> });

describe("POST /api/wallet/deposits", () => {
  it("is 401 without sign-in", async () => {
    expect((await request(app).post("/api/wallet/deposits").send({})).status).toBe(401);
    expect((await request(app).get("/api/wallet")).status).toBe(401);
  });

  it("takes $5 to $10,000", async () => {
    for (const amountCents of [499, 1_000_001, 12.5]) {
      const res = await request(app)
        .post("/api/wallet/deposits")
        .set("Cookie", cookie)
        .send({ amountCents });
      expect(res.status).toBe(400);
    }
  });

  it("starts a card payment and returns MockGateway's page, coming back to the wallet", async () => {
    mockPayment("pi_1");
    const res = await request(app)
      .post("/api/wallet/deposits")
      .set("Cookie", cookie)
      .send({ amountCents: 500 });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      paymentUrl: "https://mockgateway.com/pg/pay/pi_1",
      paymentIntentId: "pi_1",
    });
    expect(createPayment).toHaveBeenCalledWith(
      500,
      { purpose: "deposit", userId },
      "http://localhost:3000/account/wallet",
    );
  });
});

describe("confirming a deposit on return", () => {
  it("credits a succeeded deposit, which then shows in the balance and history", async () => {
    expect((await wallet()).body).toMatchObject({ availableCents: 0, entries: [] });
    expect((await succeeded("pi_dep1", 49850)).body).toEqual({
      status: "succeeded",
      purpose: "deposit",
      amountCents: 49850,
    });
    const { body } = await wallet();
    expect(body.availableCents).toBe(49850);
    expect(body.entries).toMatchObject([
      { type: "deposit", amountCents: 49850, balanceAfterCents: 49850, ref: { id: "pi_dep1" } },
    ]);
    expect(body.totals).toMatchObject({ depositedCents: 49850, deposits: 1, spentCents: 0 });
  });

  it("credits a payment once when it is confirmed again, also at the same time", async () => {
    await succeeded("pi_dep2", 2500);
    await succeeded("pi_dep2", 2500);
    await Promise.all([succeeded("pi_dep3", 1000), succeeded("pi_dep3", 1000)]);
    expect((await wallet()).body.availableCents).toBe(3500);
    expect(await LedgerEntry.countDocuments()).toBe(2);
  });

  it("credits nothing for a declined deposit or an order payment", async () => {
    const declined = await confirm(app, cookie, {
      id: "pi_dep4",
      status: "requires_payment_method",
      amount: 2500,
      metadata: { purpose: "deposit", userId },
    });
    expect(declined.body).toEqual({ status: "failed", purpose: "deposit", amountCents: 2500 });
    expect((await succeeded("pi_order", 9900, { purpose: "order", userId })).status).toBe(200);
    expect(await LedgerEntry.countDocuments()).toBe(0);
  });
});
