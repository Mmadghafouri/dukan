import mongoose from "mongoose";
import { notify, packageData } from "../modules/notifications/notify.js";
import { Package } from "../modules/orders/order.model.js";
import { earningCents, refundedCents } from "../modules/orders/place.js";
import { Store } from "../modules/stores/store.model.js";
import { post } from "../modules/wallets/ledger.js";

/**
 * Moves each seller earning whose 7-day return window has closed from pending to available, one
 * package per transaction, and tells the seller. Only Delivered packages qualify: an open return
 * keeps the package in Return requested, and a rejected one puts it back to Delivered. Dukan's
 * own packages are skipped (their earning went to platform revenue at checkout), and so is the
 * money of a store the demo reset deleted (its pending entries went with it). Safe to run twice.
 * Returns how many earnings were released.
 */
export async function releaseEarnings(now = new Date()) {
  const due = {
    status: "delivered" as const,
    earningAvailableAt: { $lte: now },
    earningReleasedAt: { $exists: false },
    "storeSnapshot.isPlatform": { $ne: true },
  };
  let released = 0;
  for (const { _id } of await Package.find(due, { _id: 1 }).lean()) {
    const done = await mongoose.connection.transaction(async (session) => {
      const pkg = await Package.findOneAndUpdate(
        { _id, ...due },
        { earningReleasedAt: now },
        { session, returnDocument: "after" },
      );
      if (!pkg) return null;
      const store = await Store.findById(pkg.store, { owner: 1 }).session(session).lean();
      // A refund already took its part out of the pending earning.
      const cents = earningCents(pkg) - refundedCents(pkg);
      if (!store || cents === 0) return null;
      const wallet = { kind: "seller" as const, owner: pkg.store };
      const ref = { kind: "package" as const, id: String(pkg._id) };
      await post(
        [
          { wallet, type: "seller_earning", bucket: "pending", amountCents: -cents, ref },
          { wallet, type: "seller_earning", amountCents: cents, ref },
        ],
        session,
      );
      return { owner: store.owner, cents };
    });
    if (!done) continue;
    released++;
    if (done.owner) {
      await notify(done.owner, "earning_released", {
        ...(await packageData(_id)),
        amountCents: done.cents,
      });
    }
  }
  return released;
}
