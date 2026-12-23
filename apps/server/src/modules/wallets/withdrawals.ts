import mongoose, { model, Schema, type Types } from "mongoose";
import { post } from "./ledger.js";

export const MIN_WITHDRAWAL_CENTS = 2000;
export const WITHDRAWAL_STATUSES = ["pending", "paid_out", "rejected"] as const;

/**
 * A seller's simulated payout. The money leaves the available balance when it is asked for, so
 * it cannot be asked for twice; an admin's rejection (phase 9) puts it back.
 */
const withdrawalSchema = new Schema(
  {
    store: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    amountCents: { type: Number, required: true, min: MIN_WITHDRAWAL_CENTS },
    status: { type: String, enum: WITHDRAWAL_STATUSES, default: "pending" },
    rejectReason: String,
    history: [
      new Schema({ status: { type: String, enum: WITHDRAWAL_STATUSES }, at: Date }, { _id: false }),
    ],
  },
  { timestamps: true },
);
withdrawalSchema.index({ store: 1, createdAt: -1 });

export const Withdrawal = model("Withdrawal", withdrawalSchema);

const ref = (id: Types.ObjectId | string) => ({ kind: "request" as const, id: String(id) });

/**
 * Takes the amount out of the store's available balance and opens the withdrawal, in one
 * transaction. Throws 409 insufficient_funds when the balance is lower.
 */
export function requestWithdrawal(store: Types.ObjectId, amountCents: number) {
  return mongoose.connection.transaction(async (session) => {
    const at = new Date();
    const [withdrawal] = await Withdrawal.create(
      [{ store, amountCents, history: [{ status: "pending", at }] }],
      { session },
    );
    await post(
      [
        {
          wallet: { kind: "seller", owner: store },
          type: "withdrawal",
          amountCents: -amountCents,
          ref: ref(withdrawal!._id),
        },
      ],
      session,
    );
    return withdrawal!;
  });
}

/** Pending → Paid out: the bank transfer is simulated, so no money moves. Null if not pending. */
export function payOut(id: Types.ObjectId | string) {
  return Withdrawal.findOneAndUpdate(
    { _id: id, status: "pending" },
    { status: "paid_out", $push: { history: { status: "paid_out", at: new Date() } } },
    { returnDocument: "after" },
  );
}
