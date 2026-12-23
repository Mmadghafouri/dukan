import type { RequestHandler, Response } from "express";
import type { Types } from "mongoose";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { errorResponse } from "../../lib/openapi.js";
import { HttpError } from "../../middleware/errors.js";
import { Order, Package } from "../orders/order.model.js";
import { Store, type StoreDoc } from "../stores/store.model.js";

/** Signed in, a Seller, and owns a store: the store goes in res.locals for storeOf(). */
export const requireStore: RequestHandler[] = [
  requireAuth,
  requireRole("seller"),
  async (req, res, next) => {
    const store = await Store.findOne({ owner: req.user!._id });
    if (!store) throw new HttpError(404, "no_store", "This account has no store");
    res.locals.store = store;
    next();
  },
];

/** The errors every seller route can answer, for the OpenAPI spec. */
export const storeErrors = {
  "401": errorResponse("Not signed in"),
  "403": errorResponse("Not a seller"),
  "404": errorResponse("The account has no store, or no such item in it"),
};

export const storeOf = (res: Response) => res.locals.store as StoreDoc;

/** "Ali H.": a buyer as a seller sees them. */
export function shortName(name: string) {
  const [first = "", last] = name.trim().split(/\s+/);
  return last ? `${first} ${last[0]}.` : first;
}

/** The start of this month and of the day 29 days ago, in UTC. */
export function periods(now = new Date()) {
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()));
  const days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 29));
  return { month, days };
}

/**
 * Each package's order and label, PK-<order digits>-<its number in the order> (PK-10521-2), with
 * the order's delivery city.
 */
export async function packageLabels(pkgs: { _id: Types.ObjectId; order: Types.ObjectId }[]) {
  const orderIds = pkgs.map((p) => p.order);
  const [orders, siblings] = await Promise.all([
    Order.find({ _id: { $in: orderIds } }, { number: 1, address: 1 }).lean(),
    Package.find({ order: { $in: orderIds } }, { order: 1 })
      .sort({ _id: 1 })
      .lean(),
  ]);
  return new Map(
    pkgs.map((p) => {
      const order = orders.find((o) => o._id.equals(p.order))!;
      const n = siblings
        .filter((s) => s.order.equals(p.order))
        .findIndex((s) => s._id.equals(p._id));
      const label = `PK-${order.number.replace(/\D/g, "")}-${n + 1}`;
      return [
        String(p._id),
        { label, order: order.number, city: order.address?.city ?? undefined },
      ];
    }),
  );
}

// A sale is a package the buyer kept or may still keep: cancelled and returned ones are not.
export const SOLD = { $nin: ["cancelled", "returned"] };

/** The store's item totals and commission on its sales this month (UTC). */
export async function monthSales(store: Types.ObjectId) {
  const [sums] = await Package.aggregate<{ salesCents: number; commissionCents: number }>([
    { $match: { store, status: SOLD, createdAt: { $gte: periods().month } } },
    {
      $group: {
        _id: null,
        salesCents: { $sum: "$itemsTotalCents" },
        commissionCents: { $sum: "$commissionCents" },
      },
    },
  ]);
  return { salesCents: sums?.salesCents ?? 0, commissionCents: sums?.commissionCents ?? 0 };
}
