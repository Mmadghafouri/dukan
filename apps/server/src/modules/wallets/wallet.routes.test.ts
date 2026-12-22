import request from "supertest";
import type Stripe from "stripe";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { stripe } from "../../lib/stripe.js";
import { useTestDb } from "../../test/db.js";
import { sendStripeEvent } from "../../test/stripe.js";
import { LedgerEntry } from "./ledger.model.js";
import { Wallet } from "./wallet.model.js";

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
  sendStripeEvent(app, "payment_intent.succeeded", {
    id,
    object: "payment_intent",
    amount: cents,
    amount_received: cents,
    metadata,
  });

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

  it("starts a card payment with no redirect and returns its client secret", async () => {
    const create = vi
      .spyOn(stripe!.paymentIntents, "create")
      .mockResolvedValue({ id: "pi_1", client_secret: "pi_1_secret_x" } as never);
    const res = await request(app)
      .post("/api/wallet/deposits")
      .set("Cookie", cookie)
      .send({ amountCents: 500 });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ clientSecret: "pi_1_secret_x", paymentIntentId: "pi_1" });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 500,
        currency: "usd",
        allowed_payment_method_types: ["card"],
        metadata: { purpose: "deposit", userId },
      }) satisfies Stripe.PaymentIntentCreateParams,
    );
  });
});

describe("the Stripe webhook", () => {
  it("refuses an event without a valid signature", async () => {
    const res = await request(app)
      .post("/api/stripe/webhook")
      .set("Content-Type", "application/json")
      .set("Stripe-Signature", "t=1,v1=nope")
      .send(JSON.stringify({ type: "payment_intent.succeeded" }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("bad_signature");
  });

  it("credits a succeeded deposit, which then shows in the balance and history", async () => {
    expect((await wallet()).body).toMatchObject({ availableCents: 0, entries: [] });
    expect((await succeeded("pi_dep1", 49850)).status).toBe(200);
    const { body } = await wallet();
    expect(body.availableCents).toBe(49850);
    expect(body.entries).toMatchObject([
      { type: "deposit", amountCents: 49850, balanceAfterCents: 49850, ref: { id: "pi_dep1" } },
    ]);
    expect(body.totals).toMatchObject({ depositedCents: 49850, deposits: 1, spentCents: 0 });
  });

  it("credits a payment once when Stripe sends it again, also at the same time", async () => {
    await succeeded("pi_dep2", 2500);
    await succeeded("pi_dep2", 2500);
    await Promise.all([succeeded("pi_dep3", 1000), succeeded("pi_dep3", 1000)]);
    expect((await wallet()).body.availableCents).toBe(3500);
    expect(await LedgerEntry.countDocuments()).toBe(2);
  });

  it("ignores payments that are not deposits and other events", async () => {
    expect((await succeeded("pi_order", 9900, { purpose: "order" })).status).toBe(200);
    const other = await sendStripeEvent(app, "charge.refunded", { id: "ch_1" });
    expect(other.status).toBe(200);
    expect(await LedgerEntry.countDocuments()).toBe(0);
  });
});
