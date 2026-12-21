import mongoose, { type Types } from "mongoose";
import { HttpError } from "../../middleware/errors.js";
import { Offer } from "../stores/offer.model.js";
import { Reservation } from "./reservation.model.js";

export const HOLD_MINUTES = 15;

type Item = { offer: Types.ObjectId | string; quantity: number };

/**
 * Takes the items off their offers' stock for 15 minutes, all or none: 409 `out_of_stock`
 * if any offer has fewer left. `ref` names the payment it waits for.
 */
export async function reserve(user: Types.ObjectId, ref: string, items: Item[]) {
  await releaseExpired();
  return mongoose.connection.transaction(async (session) => {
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
    const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60_000);
    const [held] = await Reservation.create([{ user, ref, items, expiresAt }], { session });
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
    return true;
  });
}

/**
 * Marks a held reservation used by its order, keeping the stock off. False if it had already
 * expired or been released: the caller must then not place the order as is.
 */
export async function confirmHold(ref: string, session?: mongoose.ClientSession) {
  const held = await Reservation.findOneAndUpdate(
    { ref, status: "held", expiresAt: { $gt: new Date() } },
    { status: "used" },
    { session },
  );
  return Boolean(held);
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
