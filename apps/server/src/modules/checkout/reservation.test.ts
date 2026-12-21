import mongoose, { Types } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { sendStripeEvent } from "../../test/stripe.js";
import { Offer } from "../stores/offer.model.js";
import { Reservation } from "./reservation.model.js";
import { claimHold, release, releaseExpired, reserve } from "./reservation.js";

useTestDb({ replSet: true });

const user = new Types.ObjectId();
let phone: Types.ObjectId;
let bulb: Types.ObjectId;

const stockOf = async (id: Types.ObjectId) => (await Offer.findById(id).orFail()).stock;
const claim = (ref: string) => mongoose.connection.transaction((s) => claimHold(ref, s));
const expire = (ref: string) =>
  Reservation.updateOne({ ref }, { expiresAt: new Date(Date.now() - 1000) });

beforeEach(async () => {
  await Offer.deleteMany({});
  await Reservation.deleteMany({});
  const offer = (priceCents: number, stock: number) =>
    Offer.create({
      store: new Types.ObjectId(),
      variant: new Types.ObjectId(),
      condition: "new",
      priceCents,
      stock,
      handlingDays: 1,
    });
  phone = (await offer(89900, 3))._id;
  bulb = (await offer(3900, 5))._id;
});

describe("stock reservation", () => {
  it("holds the stock for 15 minutes", async () => {
    const held = await reserve(user, "pi_a", [
      { offer: phone, quantity: 1 },
      { offer: bulb, quantity: 2 },
    ]);
    expect([await stockOf(phone), await stockOf(bulb)]).toEqual([2, 3]);
    const minutes = (held.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14.9);
    expect(minutes).toBeLessThanOrEqual(15);
  });

  it("holds all or nothing when an item has too little stock", async () => {
    const attempt = reserve(user, "pi_b", [
      { offer: bulb, quantity: 2 },
      { offer: phone, quantity: 4 },
    ]);
    await expect(attempt).rejects.toMatchObject({ status: 409, code: "out_of_stock" });
    expect([await stockOf(phone), await stockOf(bulb)]).toEqual([3, 5]);
    expect(await Reservation.countDocuments()).toBe(0);
  });

  it("puts the stock back once when the payment fails", async () => {
    await reserve(user, "pi_c", [{ offer: phone, quantity: 2 }]);
    expect(await release("pi_c")).toBe(true);
    expect(await release("pi_c")).toBe(false);
    expect(await stockOf(phone)).toBe(3);
  });

  it("a released hold claimed by a late payment takes its stock again, if it is still there", async () => {
    await reserve(user, "pi_c", [{ offer: phone, quantity: 2 }]);
    await release("pi_c");
    expect(await claim("pi_c")).toBe(true);
    expect(await stockOf(phone)).toBe(1);
    expect(await claim("pi_c")).toBe(false);
    expect(await stockOf(phone)).toBe(1);

    await reserve(user, "pi_c2", [{ offer: phone, quantity: 1 }]);
    await release("pi_c2");
    await Offer.updateOne({ _id: phone }, { stock: 0 });
    await expect(claim("pi_c2")).rejects.toMatchObject({ code: "out_of_stock" });
    expect((await Reservation.findOne({ ref: "pi_c2" }))!.status).toBe("released");
  });

  it("puts the stock back when Stripe reports the card failed", async () => {
    await reserve(user, "pi_d", [{ offer: bulb, quantity: 5 }]);
    const res = await sendStripeEvent(createApp(), "payment_intent.payment_failed", {
      id: "pi_d",
      object: "payment_intent",
      metadata: {},
    });
    expect(res.status).toBe(200);
    expect(await stockOf(bulb)).toBe(5);
    expect((await Reservation.findOne({ ref: "pi_d" }))!.status).toBe("released");
  });

  it("puts the stock back when the 15 minutes run out", async () => {
    await reserve(user, "pi_e", [{ offer: phone, quantity: 1 }]);
    await reserve(user, "pi_f", [{ offer: phone, quantity: 1 }]);
    await expire("pi_e");
    expect(await releaseExpired()).toBe(1);
    expect(await stockOf(phone)).toBe(2);
    expect(await claim("pi_f")).toBe(true);
    // A used hold keeps its stock off and is never released.
    expect(await release("pi_f")).toBe(false);
    expect(await stockOf(phone)).toBe(2);
  });

  it("releases expired holds before taking a new one, freeing their stock", async () => {
    await reserve(user, "pi_g", [{ offer: phone, quantity: 3 }]);
    await expire("pi_g");
    await reserve(user, "pi_h", [{ offer: phone, quantity: 3 }]);
    expect(await stockOf(phone)).toBe(0);
    expect((await Reservation.findOne({ ref: "pi_g" }))!.status).toBe("released");
  });
});
