import mongoose, { type ClientSession, type Types } from "mongoose";
import { HttpError } from "../../middleware/errors.js";
import { LedgerEntry, type Bucket, type LedgerType, type RefKind } from "./ledger.model.js";
import { Wallet } from "./wallet.model.js";

export type WalletKey =
  { kind: "user" | "seller"; owner: Types.ObjectId } | { kind: "platform"; owner?: undefined };

export type Posting = {
  wallet: WalletKey;
  type: LedgerType;
  /** Signed cents: positive in, negative out. */
  amountCents: number;
  /** Only seller wallets have a pending bucket. Default "available". */
  bucket?: Bucket;
  ref: { kind: RefKind; id: string };
};

const field = (bucket: Bucket) => (bucket === "pending" ? "pendingCents" : "availableCents");

/**
 * Posts entries and moves the balances in one MongoDB transaction: all of them happen or none.
 * Pass `session` to join a transaction the caller already runs (an order with its payment).
 * User and seller balances never go below zero: that throws 409 insufficient_funds and nothing
 * is written. The platform's may, since it pays discount costs out of its revenue.
 */
export function post(postings: Posting[], session?: ClientSession) {
  return session
    ? postIn(postings, session)
    : mongoose.connection.transaction((s) => postIn(postings, s));
}

async function postIn(postings: Posting[], session: ClientSession) {
  const entries = [];
  for (const { wallet, type, amountCents, bucket = "available", ref } of postings) {
    if (!Number.isInteger(amountCents) || amountCents === 0) {
      throw new Error(`Ledger amount must be a whole, non-zero number of cents: ${amountCents}`);
    }
    if (bucket === "pending" && wallet.kind !== "seller") {
      throw new Error("Only seller wallets have pending money");
    }
    const key = { kind: wallet.kind, owner: wallet.owner ?? null };
    const out = amountCents < 0;
    const guarded = out && wallet.kind !== "platform";
    const updated = await Wallet.findOneAndUpdate(
      guarded ? { ...key, [field(bucket)]: { $gte: -amountCents } } : key,
      { $inc: { [field(bucket)]: amountCents } },
      // A wallet is created by its first money in; money out needs it to exist.
      { upsert: !guarded, returnDocument: "after", session },
    );
    if (!updated) {
      throw new HttpError(409, "insufficient_funds", "There is not enough money in the wallet");
    }
    entries.push({
      wallet: updated._id,
      type,
      bucket,
      amountCents,
      balanceAfterCents: updated[field(bucket)],
      ref,
    });
  }
  return LedgerEntry.insertMany(entries, { session });
}

/** A wallet's balances worked out again from its ledger entries alone. */
export async function rebuild(wallet: Types.ObjectId) {
  const sums = await LedgerEntry.aggregate<{ _id: Bucket; cents: number }>([
    { $match: { wallet } },
    { $group: { _id: "$bucket", cents: { $sum: "$amountCents" } } },
  ]);
  const of = (bucket: Bucket) => sums.find((s) => s._id === bucket)?.cents ?? 0;
  return { availableCents: of("available"), pendingCents: of("pending") };
}
