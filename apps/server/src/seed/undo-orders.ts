import type { Types } from "mongoose";
import { release } from "../modules/checkout/reservation.js";
import { recordPrices } from "../modules/catalog/price-history.js";
import { Reservation } from "../modules/checkout/reservation.model.js";
import { Discount, Redemption } from "../modules/discounts/discount.model.js";
import { Order, Package } from "../modules/orders/order.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { rebuild } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";

/**
 * Undoes every order these buyers placed, as if it never happened: their stock holds are released,
 * the stock goes back, every ledger entry the orders wrote is deleted from any wallet (buyer,
 * sellers, platform) and those wallets are rebuilt, the codes they used count one use less, and
 * the orders and packages are deleted. Returns how many orders were deleted.
 */
export async function undoOrders(users: Types.ObjectId[]) {
  for (const hold of await Reservation.find({ user: { $in: users }, status: "held" })) {
    await release(hold.ref);
  }

  const orders = await Order.find({ user: { $in: users } });
  const packages = await Package.find({ order: { $in: orders.map((o) => o._id) } });
  // A cancelled package's stock went back when it was cancelled.
  const restocked = packages.filter((p) => p.status !== "cancelled").flatMap((p) => p.items);
  for (const { offer, quantity } of restocked) {
    await Offer.updateOne({ _id: offer }, { $inc: { stock: quantity } });
  }
  await recordPrices(restocked.map((i) => i.offer));

  const refs = [...orders.map((o) => o.number), ...packages.map((p) => String(p._id))];
  const entries = {
    "ref.id": { $in: refs },
    "ref.kind": { $in: ["order" as const, "package" as const] },
  };
  const wallets: Types.ObjectId[] = await LedgerEntry.distinct("wallet", entries);
  await LedgerEntry.deleteMany(entries);
  for (const wallet of wallets) await Wallet.updateOne({ _id: wallet }, await rebuild(wallet));

  const numbers = orders.map((o) => o.number);
  for (const r of await Redemption.find({ order: { $in: numbers } })) {
    await Discount.updateOne({ _id: r.discount }, { $inc: { usedCount: -1 } });
  }
  await Redemption.deleteMany({ order: { $in: numbers } });
  await Package.deleteMany({ _id: { $in: packages.map((p) => p._id) } });
  await Order.deleteMany({ _id: { $in: orders.map((o) => o._id) } });
  return orders.length;
}
