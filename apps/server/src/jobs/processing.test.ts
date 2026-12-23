import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { qstash } from "../lib/qstash.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { Order, Package } from "../modules/orders/order.model.js";
import { placeOrder, type Draft } from "../modules/orders/place.js";
import { rejectReturn, requestReturn } from "../modules/orders/return.js";
import { Reservation } from "../modules/checkout/reservation.model.js";
import { SellerRequest } from "../modules/requests/seller-request.model.js";
import { Store } from "../modules/stores/store.model.js";
import { Settings } from "../modules/settings/settings.model.js";
import { User } from "../modules/users/user.model.js";
import { post, rebuild } from "../modules/wallets/ledger.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { useTestDb } from "../test/db.js";
import { advance, restartWaiting, type ItemKind } from "./advance.js";
import { releaseEarnings } from "./release-earnings.js";

useTestDb({ replSet: true });
const published = vi.mocked(qstash!.publishJSON);
const DAY_MS = 24 * 60 * 60 * 1000;

const store = new Types.ObjectId();
let sara: Types.ObjectId;
let omar: Types.ObjectId; // TechHaus's owner

const autoProcessing = (on: boolean) =>
  Settings.updateOne(
    { _id: "settings" },
    { autoProcessing: on, autoProcessingSeconds: 10 },
    { upsert: true },
  );
const wallet = (kind: "user" | "seller" | "platform", owner?: Types.ObjectId) =>
  Wallet.findOne({ kind, owner: owner ?? null }).lean();

/**
 * Sara pays $129.00 from her wallet for one TechHaus package: headphones at $129.00, free
 * shipping, a $10.00 discount share, 5% commission ($6.45). TechHaus's pending earning: $122.55.
 */
async function placeOne() {
  await post([
    {
      wallet: { kind: "user", owner: sara },
      type: "deposit",
      amountCents: 50000,
      ref: { kind: "payment", id: `pi_${Math.random()}` },
    },
  ]);
  const ref = `hold_${Math.random()}`;
  await Reservation.create({ user: sara, ref, expiresAt: new Date(Date.now() + 60_000) });
  const draft: Draft = {
    user: String(sara),
    address: { city: "Erbil" },
    itemsTotalCents: 12900,
    shippingCents: 0,
    totalCents: 11900,
    walletCents: 11900,
    cardCents: 0,
    packages: [
      {
        store: String(store),
        storeSnapshot: { name: "TechHaus", slug: "techhaus", isPlatform: false },
        items: [
          {
            offer: String(new Types.ObjectId()),
            title: "Aurel Studio",
            priceCents: 12900,
            quantity: 1,
          },
        ],
        itemsTotalCents: 12900,
        shippingCents: 0,
        discountShareCents: 1000,
        commissionPercent: 5,
        commissionCents: 645,
      },
    ],
  };
  // No code is redeemed: the discount share alone drives the ledger.
  const order = await placeOrder(draft, ref);
  return String((await Package.findOne({ order: order!._id }).orFail())._id);
}

/** Runs the item's steps as QStash would, one message after another. */
async function runAll(kind: ItemKind, id: string, steps: string[]) {
  for (let i = 0; i < steps.length - 1; i++) {
    expect(await advance({ kind, id, from: steps[i]!, to: steps[i + 1]! })).toBe("moved");
  }
}
const kinds = async () =>
  (await Notification.find({ user: sara }).sort({ _id: 1 })).map((n) => n.kind);

beforeEach(async () => {
  published.mockClear();
  await Promise.all(
    [
      Order,
      Package,
      Reservation,
      Wallet,
      LedgerEntry,
      Notification,
      SellerRequest,
      User,
      Store,
    ].map((m) => (m as typeof Order).deleteMany({})),
  );
  await autoProcessing(true);
  sara = (await User.create({ name: "Sara Karimi", email: "sara@example.com" }))._id;
  omar = (await User.create({ name: "Omar Haddad", email: "omar@example.com" }))._id;
  await Store.create({ _id: store, name: "TechHaus", owner: omar });
});

describe("6.6 packages move on their own", () => {
  it("starts at payment: the first step is scheduled under the package's key", async () => {
    const id = await placeOne();
    expect(published).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { kind: "package", id, from: "paid", to: "checking" },
        deduplicationId: `package-${id}-checking`,
      }),
    );
  });

  it("runs one package to Delivered: dates set, earning still pending, a notice per step", async () => {
    const id = await placeOne();
    const before = Date.now();
    await runAll("package", id, ["paid", "checking", "sending", "delivered"]);
    const pkg = await Package.findById(id).orFail();
    expect(pkg.status).toBe("delivered");
    expect(pkg.history.map((h) => h.status)).toEqual(["paid", "checking", "sending", "delivered"]);
    expect(pkg.deliveredAt!.getTime()).toBeGreaterThanOrEqual(before);
    expect(pkg.earningAvailableAt!.getTime() - pkg.deliveredAt!.getTime()).toBe(7 * DAY_MS);
    const seller = (await wallet("seller", store))!;
    expect(seller).toMatchObject({ pendingCents: 12255, availableCents: 0 });
    expect(await kinds()).toEqual(["package_checking", "package_sent", "package_delivered"]);
    expect((await Notification.findOne({ kind: "package_sent" }))!.data).toMatchObject({
      order: (await Order.findOne().orFail()).number,
      packageId: id,
      store: "TechHaus",
    });
  });
});

describe("6.7 returns are processed", () => {
  async function delivered() {
    const id = await placeOne();
    await runAll("package", id, ["paid", "checking", "sending", "delivered"]);
    await requestReturn(id, sara, { reason: "damaged", photos: [] });
    await Notification.deleteMany({});
    return id;
  }

  it("moves Pending → Approved → Refunded: refund, reversal of earning, commission and discount", async () => {
    const id = await delivered();
    const platformBefore = (await wallet("platform"))!.availableCents;
    const saraBefore = (await wallet("user", sara))!.availableCents;

    expect(await advance({ kind: "return", id, from: "pending", to: "approved" })).toBe("moved");
    // Approved moves no money yet.
    expect((await wallet("user", sara))!.availableCents).toBe(saraBefore);
    expect(published).toHaveBeenLastCalledWith(
      expect.objectContaining({ deduplicationId: `return-${id}-refunded` }),
    );

    expect(await advance({ kind: "return", id, from: "approved", to: "refunded" })).toBe("moved");
    const pkg = await Package.findById(id).orFail();
    expect(pkg.status).toBe("returned");
    expect(pkg.returnRequest!.status).toBe("refunded");
    expect(pkg.returnRequest!.history.map((h) => h.status)).toEqual([
      "pending",
      "approved",
      "refunded",
    ]);
    // What she paid for it: items − its discount share.
    expect((await wallet("user", sara))!.availableCents).toBe(saraBefore + 12900 - 1000);
    expect(await wallet("seller", store)).toMatchObject({ pendingCents: 0, availableCents: 0 });
    // The platform gives back the commission and stops paying the discount share.
    expect((await wallet("platform"))!.availableCents).toBe(platformBefore - 645 + 1000);
    const refs = await LedgerEntry.find({ "ref.id": id, type: { $in: ["refund"] } });
    expect(refs).toHaveLength(1);
    for (const w of await Wallet.find()) expect(w.toObject()).toMatchObject(await rebuild(w._id));
    expect(await kinds()).toEqual(["return_approved", "return_refunded"]);
    expect((await Notification.findOne({ kind: "return_refunded" }))!.data.refundCents).toBe(11900);
  });

  it("never refunds twice: a repeated Refunded message changes nothing", async () => {
    const id = await delivered();
    await runAll("return", id, ["pending", "approved", "refunded"]);
    const entries = await LedgerEntry.countDocuments();
    expect(await advance({ kind: "return", id, from: "approved", to: "refunded" })).toBe("repeat");
    expect(await LedgerEntry.countDocuments()).toBe(entries);
  });

  it("a rejected request moves no money and leaves the earning pending, to move on later", async () => {
    const id = await delivered();
    const entries = await LedgerEntry.countDocuments();
    expect(await rejectReturn(id, "The photos show no damage")).toBe(true);
    const pkg = await Package.findById(id).orFail();
    expect(pkg.status).toBe("delivered");
    expect(pkg.returnRequest).toMatchObject({
      status: "rejected",
      rejectReason: "The photos show no damage",
    });
    expect(pkg.earningAvailableAt).toBeInstanceOf(Date);
    expect(await LedgerEntry.countDocuments()).toBe(entries);
    expect(await wallet("seller", store)).toMatchObject({ pendingCents: 12255 });
    // A message still on its way finds nothing to do.
    expect(await advance({ kind: "return", id, from: "pending", to: "approved" })).toBe("stale");
    // A rejected request is final.
    await expect(requestReturn(id, sara, { reason: "damaged", photos: [] })).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe("6.8 restart waiting items", () => {
  it("schedules each item left waiting while auto was off, once, under a fresh key", async () => {
    await autoProcessing(false);
    const waiting = await placeOne(); // paid
    const done = await placeOne();
    await Package.updateOne({ _id: done }, { status: "delivered" });
    const returning = await placeOne();
    await Package.updateOne(
      { _id: returning },
      {
        status: "return_requested",
        returnRequest: { reason: "damaged", photos: [], at: new Date(), status: "approved" },
      },
    );
    const request = await SellerRequest.collection.insertOne({ user: sara, status: "pending" });
    expect(published).not.toHaveBeenCalled();

    await autoProcessing(true);
    expect(await restartWaiting()).toBe(3);
    const sent = published.mock.calls.map(([m]) => m.body);
    expect(sent).toContainEqual({ kind: "package", id: waiting, from: "paid", to: "checking" });
    expect(sent).toContainEqual({
      kind: "return",
      id: returning,
      from: "approved",
      to: "refunded",
    });
    expect(sent).toContainEqual({
      kind: "seller_request",
      id: String(request.insertedId),
      from: "pending",
      to: "approved",
    });
    expect(sent).toHaveLength(3);
    expect(sent.some((b) => (b as { id: string }).id === done)).toBe(false);
    for (const [m] of published.mock.calls) expect(m.deduplicationId).toMatch(/-r\d+$/);
  });
});

describe("6.17 release seller earnings", () => {
  const DAY = 24 * 60 * 60 * 1000;
  async function deliveredOne() {
    const id = await placeOne();
    await runAll("package", id, ["paid", "checking", "sending", "delivered"]);
    return id;
  }
  const inDays = (days: number) => new Date(Date.now() + days * DAY);

  it("releases a due earning once: pending to available, with entries and a notice to the seller", async () => {
    const id = await deliveredOne();
    expect(await releaseEarnings(inDays(8))).toBe(1);
    expect(await wallet("seller", store)).toMatchObject({ pendingCents: 0, availableCents: 12255 });
    const entries = await LedgerEntry.find({ "ref.id": id, type: "seller_earning" }).sort({
      _id: 1,
    });
    expect(entries.map((e) => [e.bucket, e.amountCents])).toEqual([
      ["pending", 12255],
      ["pending", -12255],
      ["available", 12255],
    ]);
    expect((await Package.findById(id))!.earningReleasedAt).toBeInstanceOf(Date);
    const notice = await Notification.findOne({ user: omar }).orFail();
    expect(notice).toMatchObject({ kind: "earning_released", link: "/seller/wallet" });
    expect(notice.data).toMatchObject({ amountCents: 12255, store: "TechHaus", packageId: id });
    // A second run finds nothing to do.
    expect(await releaseEarnings(inDays(9))).toBe(0);
    for (const w of await Wallet.find()) expect(w.toObject()).toMatchObject(await rebuild(w._id));
  });

  it("leaves an earning not yet due", async () => {
    await deliveredOne();
    expect(await releaseEarnings(inDays(6))).toBe(0);
    expect(await wallet("seller", store)).toMatchObject({ pendingCents: 12255, availableCents: 0 });
  });

  it("leaves an earning with an open return, and releases it once the return is rejected", async () => {
    const id = await deliveredOne();
    await requestReturn(id, sara, { reason: "damaged", photos: [] });
    expect(await releaseEarnings(inDays(8))).toBe(0);
    expect(await wallet("seller", store)).toMatchObject({ pendingCents: 12255 });
    await rejectReturn(id, "The photos show no damage");
    expect(await releaseEarnings(inDays(8))).toBe(1);
    expect(await wallet("seller", store)).toMatchObject({ availableCents: 12255 });
  });

  it("skips a store the demo reset deleted, and the platform pays back its earning on a return", async () => {
    const id = await deliveredOne();
    await Store.deleteOne({ _id: store });
    await LedgerEntry.deleteMany({ wallet: (await wallet("seller", store))!._id });
    await Wallet.deleteOne({ kind: "seller", owner: store });
    expect(await releaseEarnings(inDays(8))).toBe(0);
    expect((await Package.findById(id))!.earningReleasedAt).toBeInstanceOf(Date);

    const other = await deliveredOne();
    await Store.deleteOne({ _id: store });
    await requestReturn(other, sara, { reason: "damaged", photos: [] });
    const platformBefore = (await wallet("platform"))!.availableCents;
    await runAll("return", other, ["pending", "approved", "refunded"]);
    expect((await Package.findById(other))!.status).toBe("returned");
    // The earning (12255) and commission (645) back, the discount share (1000) no longer paid.
    expect((await wallet("platform"))!.availableCents).toBe(platformBefore - 12255 - 645 + 1000);
  });
});
