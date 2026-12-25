import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Order, Package } from "../orders/order.model.js";
import { SOLD } from "../seller/seller.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { LEDGER_TYPES, LedgerEntry, REF_KINDS, BUCKETS } from "../wallets/ledger.model.js";
import { Wallet, WALLET_KINDS, type WalletKind } from "../wallets/wallet.model.js";
import { Withdrawal } from "../wallets/withdrawals.js";
import { adminErrors, PAGE_SIZE, pageQuery, requireAdmin } from "./admin.js";

const listQuery = z.object({
  type: z.enum(["all", ...LEDGER_TYPES]).default("all"),
  page: pageQuery,
});

const financeResponse = z.object({
  figures: z.object({
    salesCents: z
      .int()
      .meta({ description: "Item totals of every sold package; from the orders, not the ledger" }),
    sellerEarningsCents: z.int().meta({ description: "Seller earnings, net of reversals" }),
    commissionCents: z.int().meta({ description: "The platform's commission, net of reversals" }),
    discountCostCents: z.int().meta({ description: "What discount codes cost the platform" }),
    refundsCents: z.int().meta({ description: "Refunds into buyers' wallets" }),
    paidOutCents: z.int().meta({ description: "Withdrawals paid out to sellers' banks" }),
    paidOut: z.int().meta({ description: "How many withdrawals were paid out" }),
    platformNetCents: z.int().meta({ description: "The platform wallet's balance" }),
  }),
  commissionBySeller: z
    .array(z.object({ store: z.string(), cents: z.int() }))
    .meta({ description: "Largest first; adds up to figures.commissionCents" }),
  discountCostByCode: z
    .array(z.object({ code: z.string(), cents: z.int() }))
    .meta({ description: "Largest first; adds up to figures.discountCostCents" }),
  ledger: z.object({
    entries: z.array(
      z.object({
        id: z.string(),
        at: z.iso.datetime(),
        type: z.enum(LEDGER_TYPES),
        bucket: z.enum(BUCKETS),
        wallet: z.object({
          kind: z.enum(WALLET_KINDS),
          name: z.string().meta({ description: "The person, the store, or Platform" }),
        }),
        amountCents: z.int().meta({ description: "Signed: in is positive" }),
        balanceAfterCents: z.int(),
        ref: z.object({
          kind: z.enum(REF_KINDS),
          id: z.string(),
          order: z
            .string()
            .optional()
            .meta({ description: "The order number, for an order or package" }),
          store: z.string().optional().meta({ description: "The package's store" }),
        }),
      }),
    ),
    total: z.int(),
    page: z.int(),
    pageSize: z.int(),
  }),
});

/** Lean entries with `ref`, which the schema requires. */
const withRef = <T extends { ref?: { kind?: string; id?: string } | null }>(entries: T[]) =>
  entries.map((e) => ({ ...e, ref: e.ref as NonNullable<T["ref"]> }));

/** Every ledger entry's sum by wallet kind and type: the figures come from here. */
async function sums() {
  const rows = await LedgerEntry.aggregate<{
    _id: { kind: WalletKind; type: string };
    cents: number;
  }>([
    { $lookup: { from: "wallets", localField: "wallet", foreignField: "_id", as: "w" } },
    {
      $group: {
        _id: { kind: { $first: "$w.kind" }, type: "$type" },
        cents: { $sum: "$amountCents" },
      },
    },
  ]);
  return (kind: WalletKind, type?: string) =>
    rows
      .filter((r) => r._id.kind === kind && (!type || r._id.type === type))
      .reduce((sum, r) => sum + r.cents, 0);
}

/**
 * The platform's commission per store and discount cost per code, summed from its ledger
 * entries on packages.
 */
export async function platformByPackage() {
  const platform = await Wallet.findOne({ kind: "platform" }, { _id: 1 }).lean();
  // shortcut: every platform entry is read into memory; group in an aggregation once the ledger
  // reaches the hundreds of thousands.
  const entries = platform
    ? await LedgerEntry.find(
        {
          wallet: platform._id,
          type: { $in: ["commission", "discount_cost"] },
          "ref.kind": "package",
        },
        { type: 1, amountCents: 1, "ref.id": 1 },
      )
        .lean()
        .then(withRef)
    : [];
  const pkgs = await Package.find(
    { _id: { $in: [...new Set(entries.map((e) => e.ref.id))] } },
    { order: 1, "storeSnapshot.name": 1 },
  ).lean();
  const orders = await Order.find(
    { _id: { $in: pkgs.map((p) => p.order) } },
    { discount: 1 },
  ).lean();
  const pkgOf = new Map(pkgs.map((p) => [String(p._id), p]));
  const codeOf = new Map(orders.map((o) => [String(o._id), o.discount?.code ?? ""]));
  const commission = new Map<string, number>();
  const discount = new Map<string, number>();
  for (const e of entries) {
    const pkg = pkgOf.get(e.ref.id);
    if (e.type === "commission") {
      const store = pkg?.storeSnapshot?.name ?? "";
      commission.set(store, (commission.get(store) ?? 0) + e.amountCents);
    } else {
      const code = pkg ? (codeOf.get(String(pkg.order)) ?? "") : "";
      discount.set(code, (discount.get(code) ?? 0) - e.amountCents);
    }
  }
  return { commission, discount };
}

const largestFirst = <K extends string>(m: Map<string, number>, key: K) =>
  [...m]
    .map(([name, cents]) => ({ [key]: name, cents }) as Record<K, string> & { cents: number })
    .sort((a, b) => b.cents - a.cents);

/** The wallet each entry belongs to, by name, and each package's order and store. */
async function ledgerRows(entries: Awaited<ReturnType<typeof pageOf>>) {
  const wallets = await Wallet.find({ _id: { $in: entries.map((e) => e.wallet) } }).lean();
  const owners = (kind: WalletKind) =>
    wallets.filter((w) => w.kind === kind).map((w) => w.owner as Types.ObjectId);
  const pkgIds = entries.filter((e) => e.ref.kind === "package").map((e) => e.ref.id);
  const orderIds = entries.filter((e) => e.ref.kind === "order").map((e) => e.ref.id);
  const [users, stores, pkgs] = await Promise.all([
    User.find({ _id: { $in: owners("user") } }, { name: 1 }).lean(),
    Store.find({ _id: { $in: owners("seller") } }, { name: 1 }).lean(),
    Package.find({ _id: { $in: pkgIds } }, { order: 1, "storeSnapshot.name": 1 }).lean(),
  ]);
  const orders = await Order.find(
    { _id: { $in: [...orderIds, ...pkgs.map((p) => p.order)] } },
    { number: 1 },
  ).lean();
  const numberOf = (id?: unknown) => orders.find((o) => String(o._id) === String(id))?.number;
  return entries.map((e) => {
    const w = wallets.find((x) => x._id.equals(e.wallet));
    const owner = w?.owner;
    const name =
      w?.kind === "platform"
        ? "Platform"
        : ((w?.kind === "user" ? users : stores).find((x) => owner && x._id.equals(owner))?.name ??
          "");
    const pkg = e.ref.kind === "package" ? pkgs.find((p) => String(p._id) === e.ref.id) : undefined;
    return {
      id: String(e._id),
      at: e.createdAt.toISOString(),
      type: e.type,
      bucket: e.bucket,
      wallet: { kind: w?.kind ?? "platform", name },
      amountCents: e.amountCents,
      balanceAfterCents: e.balanceAfterCents,
      ref: {
        kind: e.ref.kind,
        id: e.ref.id,
        order: e.ref.kind === "order" ? numberOf(e.ref.id) : pkg && numberOf(pkg.order),
        store: pkg?.storeSnapshot?.name ?? undefined,
      },
    };
  });
}

const pageOf = (filter: object, page: number) =>
  LedgerEntry.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE)
    .lean()
    .then(withRef);

export const adminFinanceRouter = Router();
adminFinanceRouter.use(...requireAdmin);

adminFinanceRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { type, page } = req.query as unknown as z.infer<typeof listQuery>;
  const filter = type === "all" ? {} : { type };
  const [sum, byPackage, sales, paid, entries, total] = await Promise.all([
    sums(),
    platformByPackage(),
    Package.aggregate<{ cents: number }>([
      { $match: { status: SOLD } },
      { $group: { _id: null, cents: { $sum: "$itemsTotalCents" } } },
    ]),
    Withdrawal.aggregate<{ cents: number; n: number }>([
      { $match: { status: "paid_out" } },
      { $group: { _id: null, cents: { $sum: "$amountCents" }, n: { $sum: 1 } } },
    ]),
    pageOf(filter, page),
    LedgerEntry.countDocuments(filter),
  ]);
  const body: z.infer<typeof financeResponse> = {
    figures: {
      salesCents: sales[0]?.cents ?? 0,
      sellerEarningsCents: sum("seller", "seller_earning"),
      commissionCents: sum("platform", "commission"),
      discountCostCents: -sum("platform", "discount_cost"),
      refundsCents: sum("user", "refund"),
      paidOutCents: paid[0]?.cents ?? 0,
      paidOut: paid[0]?.n ?? 0,
      platformNetCents: sum("platform"),
    },
    commissionBySeller: largestFirst(byPackage.commission, "store"),
    discountCostByCode: largestFirst(byPackage.discount, "code"),
    ledger: { entries: await ledgerRows(entries), total, page, pageSize: PAGE_SIZE },
  };
  res.json(body);
});

export const adminFinancePaths: ZodOpenApiPathsObject = {
  "/api/admin/finance": {
    get: {
      summary: "Platform money: figures, commission by seller, discount-code cost and the ledger",
      description: "Every figure but sales is a sum of ledger entries.",
      requestParams: { query: listQuery },
      responses: {
        "200": {
          description: "The figures and one page of the ledger",
          content: json(financeResponse),
        },
        "400": errorResponse("Invalid query"),
        ...adminErrors,
      },
    },
  },
};
