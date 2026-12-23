import mongoose, { type ClientSession, type Types } from "mongoose";
import { HttpError } from "../../middleware/errors.js";
import { recordPrices } from "../catalog/price-history.js";
import { Offer } from "../stores/offer.model.js";
import { Store } from "../stores/store.model.js";
import { post, type Posting } from "../wallets/ledger.js";
import { Package, type PackageDoc, type PackageStatus } from "./order.model.js";
import { earningCents, refundedCents } from "./place.js";

const CANCELLABLE: PackageStatus[] = ["paid", "checking"];

/**
 * Cancels the buyer's package while it is Paid or Checking, in one transaction: refunds what was
 * paid for it (items + shipping − its discount share) to the buyer's wallet, takes back the
 * seller's pending earning, the commission and the platform's discount cost, and restores the
 * stock. 404 if it is not the buyer's, 409 `not_cancellable` once it is on its way. `by` is who
 * cancelled it: the buyer, or an admin.
 */
export async function cancelPackage(id: string, user: Types.ObjectId, by = user) {
  return mongoose.connection.transaction(async (session) => {
    const pkg = await Package.findOneAndUpdate(
      { _id: id, user, status: { $in: CANCELLABLE } },
      { status: "cancelled", $push: { history: { status: "cancelled", at: new Date(), by } } },
      { session, returnDocument: "after" },
    );
    if (!pkg) {
      const exists = await Package.exists({ _id: id, user }).session(session);
      if (!exists) throw new HttpError(404, "not_found", "No such package");
      throw new HttpError(409, "not_cancellable", "This package can no longer be cancelled");
    }

    const refundCents = await reverseMoney(pkg, session);
    for (const { offer, quantity } of pkg.items) {
      await Offer.updateOne({ _id: offer }, { $inc: { stock: quantity } }, { session });
    }
    await recordPrices(
      pkg.items.map((i) => i.offer),
      session,
    );
    return { refundCents };
  });
}

/**
 * Pays back a package that will not be kept (cancelled or returned), inside the caller's
 * transaction: what the buyer paid for it (items + shipping − its discount share) to their wallet,
 * and the reverse of each package entry placeOrder() wrote: the seller's pending earning (or the
 * platform's, for Dukan's own packages), the commission and the platform's discount cost. Both
 * leave out what an admin already refunded from the earning.
 * Returns the refund in cents.
 */
export async function reverseMoney(pkg: PackageDoc, session: ClientSession) {
  // An admin's earlier refunds were paid by the seller's earning (or the platform): both sides
  // move only what is left.
  const done = refundedCents(pkg);
  const refundCents = pkg.itemsTotalCents + pkg.shippingCents - pkg.discountShareCents - done;
  const ref = { kind: "package" as const, id: String(pkg._id) };
  const platform = { kind: "platform" as const };
  // The demo reset deletes an inactive visitor's store with its wallet; the platform then pays
  // back the earning (decided by the owner, 23 Dec 2026).
  const storeGone =
    !pkg.storeSnapshot?.isPlatform && !(await Store.exists({ _id: pkg.store }).session(session));
  const postings: Posting[] = [
    { wallet: { kind: "user", owner: pkg.user }, type: "refund", amountCents: refundCents, ref },
    pkg.storeSnapshot?.isPlatform
      ? { wallet: platform, type: "seller_earning", amountCents: done - pkg.shippingCents, ref }
      : storeGone
        ? { wallet: platform, type: "seller_earning", amountCents: done - earningCents(pkg), ref }
        : {
            wallet: { kind: "seller", owner: pkg.store },
            type: "seller_earning",
            bucket: "pending",
            amountCents: done - earningCents(pkg),
            ref,
          },
    { wallet: platform, type: "commission", amountCents: -pkg.commissionCents, ref },
    { wallet: platform, type: "discount_cost", amountCents: pkg.discountShareCents, ref },
  ];
  await post(
    postings.filter((p) => p.amountCents !== 0),
    session,
  );
  return refundCents;
}
