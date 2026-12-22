import mongoose, { Types } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import { useTestDb } from "../../test/db.js";
import { post, rebuild, type WalletKey } from "./ledger.js";
import { LedgerEntry } from "./ledger.model.js";
import { Wallet } from "./wallet.model.js";

useTestDb({ replSet: true });

const sara: WalletKey = { kind: "user", owner: new Types.ObjectId() };
const techhaus: WalletKey = { kind: "seller", owner: new Types.ObjectId() };
const platform: WalletKey = { kind: "platform" };
const order = { kind: "order", id: "SA-10482" } as const;
const pkg = { kind: "package", id: "SA-10482-1" } as const;

const walletOf = (key: WalletKey) =>
  Wallet.findOne({ kind: key.kind, owner: key.owner ?? null }).orFail();
let payments = 0;
const deposit = (cents: number) =>
  post([
    {
      wallet: sara,
      type: "deposit",
      amountCents: cents,
      ref: { kind: "payment", id: `pi_${++payments}` },
    },
  ]);

/** Every wallet's stored balances equal the ones worked out from its ledger. */
async function expectLedgerMatches() {
  const wallets = await Wallet.find();
  expect(wallets.length).toBeGreaterThan(0);
  for (const w of wallets) {
    expect(await rebuild(w._id)).toEqual({
      availableCents: w.availableCents,
      pendingCents: w.pendingCents,
    });
  }
}

beforeEach(async () => {
  await Wallet.deleteMany({});
  await LedgerEntry.deleteMany({});
});

describe("ledger post", () => {
  it("creates the wallet on its first deposit and records the balance after", async () => {
    const [entry] = await deposit(49850);
    expect(entry).toMatchObject({ type: "deposit", bucket: "available", amountCents: 49850 });
    expect(entry!.balanceAfterCents).toBe(49850);
    const [second] = await deposit(150);
    expect(second!.balanceAfterCents).toBe(50000);
    expect((await walletOf(sara)).availableCents).toBe(50000);
  });

  it("moves an order's money through every wallet and stays rebuildable", async () => {
    await deposit(49850);
    // $899 item, 5% commission ($44.95), free shipping, $10 discount paid by the platform.
    await post([
      { wallet: sara, type: "order_payment", amountCents: -25000, ref: order },
      { wallet: techhaus, type: "seller_earning", bucket: "pending", amountCents: 85405, ref: pkg },
      { wallet: platform, type: "commission", amountCents: 4495, ref: pkg },
      { wallet: platform, type: "discount_cost", amountCents: -1000, ref: pkg },
    ]);
    expect((await walletOf(sara)).availableCents).toBe(24850);
    expect(await walletOf(techhaus)).toMatchObject({ pendingCents: 85405, availableCents: 0 });
    expect((await walletOf(platform)).availableCents).toBe(3495);

    // The return window closes: the earning moves from pending to available.
    await post([
      {
        wallet: techhaus,
        type: "seller_earning",
        bucket: "pending",
        amountCents: -85405,
        ref: pkg,
      },
      { wallet: techhaus, type: "seller_earning", amountCents: 85405, ref: pkg },
    ]);
    expect(await walletOf(techhaus)).toMatchObject({ pendingCents: 0, availableCents: 85405 });
    await expectLedgerMatches();
  });

  it("refuses to take a wallet below zero and writes nothing from the batch", async () => {
    await deposit(10000);
    const attempt = post([
      { wallet: platform, type: "commission", amountCents: 500, ref: pkg },
      { wallet: sara, type: "order_payment", amountCents: -10001, ref: order },
    ]);
    await expect(attempt).rejects.toMatchObject({ status: 409, code: "insufficient_funds" });
    expect((await walletOf(sara)).availableCents).toBe(10000);
    expect(await Wallet.countDocuments({ kind: "platform" })).toBe(0);
    expect(await LedgerEntry.countDocuments()).toBe(1);
    await expectLedgerMatches();
  });

  it("refuses money out of a wallet that does not exist yet", async () => {
    await expect(
      post([{ wallet: sara, type: "order_payment", amountCents: -1, ref: order }]),
    ).rejects.toMatchObject({ code: "insufficient_funds" });
    expect(await Wallet.countDocuments()).toBe(0);
  });

  it("lets the platform's revenue go below zero (discount costs)", async () => {
    await post([{ wallet: platform, type: "discount_cost", amountCents: -1000, ref: pkg }]);
    expect((await walletOf(platform)).availableCents).toBe(-1000);
  });

  it("never spends the same money twice when two payments race", async () => {
    await deposit(49850);
    const pay = () =>
      post([{ wallet: sara, type: "order_payment", amountCents: -30000, ref: order }]);
    const results = await Promise.allSettled([pay(), pay()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await walletOf(sara)).availableCents).toBe(19850);
    await expectLedgerMatches();
  });

  it("joins the caller's transaction and rolls back with it", async () => {
    await deposit(49850);
    await expect(
      mongoose.connection.transaction(async (session) => {
        await post(
          [{ wallet: sara, type: "order_payment", amountCents: -25000, ref: order }],
          session,
        );
        throw new Error("The order could not be created");
      }),
    ).rejects.toThrow("could not be created");
    expect((await walletOf(sara)).availableCents).toBe(49850);
    expect(await LedgerEntry.countDocuments()).toBe(1);
  });

  it("rejects amounts that are zero or not whole cents, and pending money outside seller wallets", async () => {
    for (const amountCents of [0, 1.5]) {
      await expect(
        post([{ wallet: sara, type: "adjustment", amountCents, ref: order }]),
      ).rejects.toThrow("whole, non-zero");
    }
    await expect(
      post([{ wallet: sara, type: "refund", bucket: "pending", amountCents: 100, ref: pkg }]),
    ).rejects.toThrow("Only seller wallets");
  });
});

describe("ledger entries", () => {
  it("cannot be changed once written", async () => {
    const [entry] = await deposit(500);
    await expect(LedgerEntry.updateOne({ _id: entry!._id }, { amountCents: 1 })).rejects.toThrow(
      "cannot be changed",
    );
    await expect(
      LedgerEntry.findOneAndUpdate({ _id: entry!._id }, { amountCents: 1 }),
    ).rejects.toThrow("cannot be changed");
    const doc = await LedgerEntry.findById(entry!._id).orFail();
    doc.amountCents = 1;
    await expect(doc.save()).rejects.toThrow("cannot be changed");
    expect((await LedgerEntry.findById(entry!._id).orFail()).amountCents).toBe(500);
  });
});
