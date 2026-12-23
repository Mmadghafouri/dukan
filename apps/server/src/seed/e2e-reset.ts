import { Types } from "mongoose";
import { hashPassword } from "../modules/auth/password.js";
import { Cart } from "../modules/cart/cart.model.js";
import { release } from "../modules/checkout/reservation.js";
import { Reservation } from "../modules/checkout/reservation.model.js";
import { Discount, Redemption } from "../modules/discounts/discount.model.js";
import { Counter, Order, Package } from "../modules/orders/order.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { User } from "../modules/users/user.model.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { rebuild } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { seedCheckout } from "./checkout.js";

/**
 * Puts Sara back to the checkout seed for the end-to-end test (5.27): her orders are undone (the
 * stock, every ledger entry they wrote in any wallet, the codes they used), the counter is set so
 * her next order is SA-10482 again, her cart is emptied (the test's guest cart fills it) and she
 * gets `password`, so the test can sign in. Needs seedAccounts, seedCatalog and seedCheckout first.
 */
export async function resetSaraForE2e(password: string) {
  const user = (await User.findOne({ email: "sara.karimi@example.com" }).orFail())._id;

  for (const hold of await Reservation.find({ user, status: "held" })) await release(hold.ref);

  const orders = await Order.find({ user });
  const packages = await Package.find({ order: { $in: orders.map((o) => o._id) } });
  // A cancelled package's stock went back when it was cancelled.
  for (const p of packages.filter((p) => p.status !== "cancelled")) {
    for (const { offer, quantity } of p.items) {
      await Offer.updateOne({ _id: offer }, { $inc: { stock: quantity } });
    }
  }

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
  await Order.deleteMany({ user });

  // Back to 481, unless someone else's order already took a higher number.
  const last = await Order.findOne().sort({ number: -1 });
  const seq = Math.max(481, last ? Number(last.number.slice(3)) - 10000 : 0);
  await Counter.updateOne({ _id: "order" }, { $set: { seq } }, { upsert: true });

  await seedCheckout();
  await Cart.updateOne({ user }, { $pull: { items: { savedForLater: false } } });
  await User.updateOne({ _id: user }, { $set: { passwordHash: await hashPassword(password) } });
}
