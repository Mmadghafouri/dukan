import type { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { seedAccounts } from "../../seed/accounts.js";
import { seedCatalog } from "../../seed/catalog.js";
import { seedKarimiSales } from "../../seed/karimi.js";
import { useTestDb } from "../../test/db.js";
import { ACCESS_COOKIE, signAccessToken } from "../auth/session.js";
import { Order, Package } from "../orders/order.model.js";
import { User } from "../users/user.model.js";
import { post } from "../wallets/ledger.js";
import { LedgerEntry, type LedgerType } from "../wallets/ledger.model.js";
import { Wallet, type WalletKind } from "../wallets/wallet.model.js";
import { Withdrawal } from "../wallets/withdrawals.js";
import { Store } from "../stores/store.model.js";

useTestDb({ replSet: true });
const app = createApp();

let owner: Types.ObjectId;
const finance = (query = "") =>
  request(app)
    .get(`/api/admin/finance${query}`)
    .set("Cookie", `${ACCESS_COOKIE}=${signAccessToken(String(owner))}`);

/** The sum of every ledger entry of one wallet kind and type, straight from the database. */
async function ledgerSum(kind: WalletKind, type?: LedgerType) {
  const wallets = await Wallet.find({ kind }, { _id: 1 }).lean();
  const entries = await LedgerEntry.find({
    wallet: { $in: wallets.map((w) => w._id) },
    ...(type && { type }),
  }).lean();
  return entries.reduce((sum, e) => sum + e.amountCents, 0);
}

beforeAll(async () => {
  await seedAccounts({
    name: "Owner",
    email: "owner@example.com",
    password: "correct horse battery",
  });
  await seedCatalog();
  await seedKarimiSales();
  owner = (await User.findOne({ isOwner: true }).orFail())._id;

  // One package bought with SAVE10, which cost the platform $5, and a $12 refund to its buyer.
  const pkg = await Package.findOne().orFail();
  await Order.updateOne({ _id: pkg.order }, { discount: { code: "SAVE10", cents: 500 } });
  const ref = { kind: "package" as const, id: String(pkg._id) };
  await post([
    { wallet: { kind: "platform" }, type: "discount_cost", amountCents: -500, ref },
    { wallet: { kind: "user", owner: pkg.user }, type: "refund", amountCents: 1200, ref },
    { wallet: { kind: "platform" }, type: "refund", amountCents: -1200, ref },
  ]);
});

describe("GET /api/admin/finance", () => {
  it("gives figures that equal the ledger", async () => {
    const res = await finance();
    expect(res.status).toBe(200);
    const { figures } = res.body;
    expect(figures.commissionCents).toBeGreaterThan(0);
    expect(figures.commissionCents).toBe(await ledgerSum("platform", "commission"));
    expect(figures.discountCostCents).toBe(500);
    expect(figures.discountCostCents).toBe(-(await ledgerSum("platform", "discount_cost")));
    expect(figures.refundsCents).toBe(await ledgerSum("user", "refund"));
    expect(figures.sellerEarningsCents).toBe(await ledgerSum("seller", "seller_earning"));
    const platform = await Wallet.findOne({ kind: "platform" }).orFail();
    expect(figures.platformNetCents).toBe(platform.availableCents);
    expect(figures.platformNetCents).toBe(await ledgerSum("platform"));
  });

  it("sums only the withdrawals paid out", async () => {
    const store = (await Store.findOne({ name: "Karimi Tech" }).orFail())._id;
    await Withdrawal.create([
      { store, amountCents: 3000, status: "paid_out" },
      { store, amountCents: 4500, status: "paid_out" },
      { store, amountCents: 9900, status: "pending" },
    ]);
    const { figures } = (await finance()).body;
    expect(figures).toMatchObject({ paidOutCents: 7500, paidOut: 2 });
  });

  it("splits commission by seller and discount cost by code, adding up to the figures", async () => {
    const { body } = await finance();
    const sum = (rows: { cents: number }[]) => rows.reduce((s, r) => s + r.cents, 0);
    expect(sum(body.commissionBySeller)).toBe(body.figures.commissionCents);
    expect(body.commissionBySeller.map((r: { store: string }) => r.store)).toContain("Karimi Tech");
    const cents = body.commissionBySeller.map((r: { cents: number }) => r.cents);
    expect(cents).toEqual([...cents].sort((a, b) => b - a));
    expect(body.discountCostByCode).toEqual([{ code: "SAVE10", cents: 500 }]);
  });

  it("pages the ledger, newest first, with each entry's wallet and order", async () => {
    const { body } = await finance();
    expect(body.ledger.total).toBe(await LedgerEntry.countDocuments());
    expect(body.ledger.entries).toHaveLength(Math.min(20, body.ledger.total));
    const [newest] = body.ledger.entries;
    expect(newest.ref.order).toMatch(/^SA-\d+$/);
    const names = body.ledger.entries.map((e: { wallet: { name: string } }) => e.wallet.name);
    expect(names).toContain("Platform");
    expect(names.every(Boolean)).toBe(true);
  });

  it("filters the ledger by type", async () => {
    const { body } = await finance("?type=commission");
    expect(body.ledger.total).toBe(await LedgerEntry.countDocuments({ type: "commission" }));
    expect(body.ledger.entries.every((e: { type: string }) => e.type === "commission")).toBe(true);
    expect((await finance("?type=gift")).status).toBe(400);
  });
});
