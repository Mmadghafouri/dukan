import mongoose, { type Types } from "mongoose";
import { Address } from "../modules/addresses/address.model.js";
import { EmailCode } from "../modules/auth/email-code.model.js";
import { Session } from "../modules/auth/session.model.js";
import { Cart } from "../modules/cart/cart.model.js";
import { release } from "../modules/checkout/reservation.js";
import { Reservation } from "../modules/checkout/reservation.model.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { AdminRequest } from "../modules/requests/admin-request.model.js";
import { SellerRequest } from "../modules/requests/seller-request.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { User } from "../modules/users/user.model.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { rebuild } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { seedDemoAccounts } from "../seed/accounts.js";
import { seedCatalog } from "../seed/catalog.js";
import { seedCheckout } from "../seed/checkout.js";
import { undoOrders } from "../seed/undo-orders.js";

const INACTIVE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Deletes a visitor with everything they own, in one transaction: their store, its offers (also
 * out of other carts) and its wallet, their own wallet, both wallets' ledger entries, cart,
 * addresses, notifications, sessions, codes and requests. Orders they placed stay for the sellers
 * who sent them, and their store's packages stay in other buyers' orders with their snapshots
 * (decided by the owner, 23 Dec 2026).
 */
async function deleteVisitor(user: Types.ObjectId, email?: string | null) {
  for (const hold of await Reservation.find({ user, status: "held" })) await release(hold.ref);
  await mongoose.connection.transaction(async (session) => {
    const store = await Store.findOne({ owner: user }).session(session);
    const wallets: { kind: "user" | "seller"; owner: Types.ObjectId }[] = [
      { kind: "user", owner: user },
    ];
    if (store) {
      const offers = await Offer.find({ store: store._id }).session(session).distinct("_id");
      await Cart.updateMany(
        { "items.offer": { $in: offers } },
        { $pull: { items: { offer: { $in: offers } } } },
        { session },
      );
      await Offer.deleteMany({ store: store._id }, { session });
      await store.deleteOne({ session });
      wallets.push({ kind: "seller", owner: store._id });
    }
    const walletIds = await Wallet.find({ $or: wallets }).session(session).distinct("_id");
    await LedgerEntry.deleteMany({ wallet: { $in: walletIds } }, { session });
    await Wallet.deleteMany({ _id: { $in: walletIds } }, { session });
    for (const m of [Cart, Address, Notification, SellerRequest, AdminRequest, Reservation]) {
      await (m as typeof Cart).deleteMany({ user }, { session });
    }
    await Session.deleteMany({ userId: user }, { session });
    if (email) await EmailCode.deleteMany({ email }, { session });
    await User.deleteOne({ _id: user }, { session });
  });
}

/**
 * The nightly demo reset (PRD, demo; QStash schedule at 03:00 UTC). Each step is safe to run
 * again, so a reset that fails half way is finished by the next one. Admin settings stay.
 * 1. The seeded accounts' orders are undone everywhere (since the last reset: the reset deletes
 *    them every night), with their notifications and requests.
 * 2. Visitors with no activity for 7 days are deleted with everything they own.
 * 3. The demo accounts, the seeded catalog (offers' stock and prices) and Sara's wallet, cart and
 *    addresses go back to the seed.
 * 4. The platform's revenue is rebuilt from the ledger entries that remain.
 */
export async function demoReset(now = new Date()) {
  const seeded = await User.find({ isSeed: true }).distinct("_id");
  const deletedOrders = await undoOrders(seeded);
  for (const m of [Notification, SellerRequest, AdminRequest]) {
    await (m as typeof Notification).deleteMany({ user: { $in: seeded } });
  }

  const cutoff = new Date(now.getTime() - INACTIVE_MS);
  const visitors = await User.find(
    {
      isSeed: { $ne: true },
      $or: [
        { lastActiveAt: { $lt: cutoff } },
        { lastActiveAt: { $exists: false }, createdAt: { $lt: cutoff } },
      ],
    },
    { email: 1 },
  ).lean();
  for (const v of visitors) await deleteVisitor(v._id, v.email);

  await seedDemoAccounts();
  await seedCatalog();
  await seedCheckout();

  const platform = await Wallet.findOne({ kind: "platform" });
  if (platform) await Wallet.updateOne({ _id: platform._id }, await rebuild(platform._id));

  return { deletedOrders, deletedVisitors: visitors.length };
}
