import mongoose, { type Types } from "mongoose";
import { HttpError } from "../../middleware/errors.js";
import { recordPrices } from "../catalog/price-history.js";
import { Offer } from "../stores/offer.model.js";
import { Reservation } from "./reservation.model.js";

export const HOLD_MINUTES = 15;

type Item = { offer: Types.ObjectId | string; quantity: number };

/** Takes the items off their offers' stock, all or none (409 `out_of_stock`). */
async function take(items: Item[], session: mongoose.ClientSession) {
  for (const { offer, quantity } of items) {
    const taken = await Offer.updateOne(
      { _id: offer, stock: { $gte: quantity } },
      { $inc: { stock: -quantity } },
      { session },
    );
    if (!taken.modifiedCount) {
      throw new HttpError(409, "out_of_stock", "An item in the cart no longer has enough stock");
    }
  }
  await recordPrices(
    items.map((i) => i.offer),
    session,
  );
}

/**
 * Takes the items off their offers' stock for 15 minutes, all or none: 409 `out_of_stock`
 * if any offer has fewer left. `ref` names the payment it waits for.
 */
export async function reserve(user: Types.ObjectId, ref: string, items: Item[], draft?: unknown) {
  await releaseExpired();
  return mongoose.connection.transaction(async (session) => {
    await take(items, session);
    const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60_000);
    const [held] = await Reservation.create([{ user, ref, items, expiresAt, draft }], { session });
    return held!;
  });
}

/** Puts a held reservation's stock back (payment failed). False if it was not held. */
export async function release(ref: string) {
  return mongoose.connection.transaction(async (session) => {
    const held = await Reservation.findOneAndUpdate(
      { ref, status: "held" },
      { status: "released" },
      { session },
    );
    if (!held) return false;
    for (const { offer, quantity } of held.items) {
      await Offer.updateOne({ _id: offer }, { $inc: { stock: quantity } }, { session });
    }
    await recordPrices(
      held.items.map((i) => i.offer),
      session,
    );
    return true;
  });
}

/**
 * Marks a hold used by its order, in the order's transaction, keeping the stock off. A hold
 * that ran out or was released (a card paid late, or retried after a failure) takes its stock
 * again, or throws 409 `out_of_stock` if it is gone. False if an order already used the hold.
 */
export async function claimHold(ref: string, session: mongoose.ClientSession) {
  const hold = await Reservation.findOneAndUpdate(
    { ref, status: { $ne: "used" } },
    { status: "used" },
    { session },
  );
  if (!hold) return false;
  if (hold.status === "released") await take(hold.items, session);
  return true;
}

/** Releases every hold past its 15 minutes. Returns how many it released. */
export async function releaseExpired() {
  const due = await Reservation.find({ status: "held", expiresAt: { $lte: new Date() } })
    .select("ref")
    .lean();
  let released = 0;
  for (const { ref } of due) if (await release(ref)) released++;
  return released;
}
