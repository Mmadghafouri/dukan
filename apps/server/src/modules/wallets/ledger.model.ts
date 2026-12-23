import { model, Schema } from "mongoose";

export const LEDGER_TYPES = [
  "deposit",
  "order_payment",
  "seller_earning",
  "commission",
  "refund",
  "withdrawal",
  "discount_cost",
  "adjustment",
] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];

export const BUCKETS = ["available", "pending"] as const;
export type Bucket = (typeof BUCKETS)[number];

// "payment" is a Stripe PaymentIntent id, for deposits; "seed" is the demo seed's adjustment.
export const REF_KINDS = ["order", "package", "request", "payment", "seed"] as const;
export type RefKind = (typeof REF_KINDS)[number];

const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };

/** One money movement. Written once, never changed: a correction is a new entry. */
const ledgerEntrySchema = new Schema(
  {
    wallet: { type: Schema.Types.ObjectId, ref: "Wallet", required: true },
    type: { type: String, enum: LEDGER_TYPES, required: true },
    bucket: { type: String, enum: BUCKETS, default: "available" },
    // Signed: money in is positive, money out negative.
    amountCents: { type: Number, required: true, validate: wholeNumber },
    // The bucket's balance right after this entry.
    balanceAfterCents: { type: Number, required: true, validate: wholeNumber },
    ref: {
      kind: { type: String, enum: REF_KINDS, required: true },
      id: { type: String, required: true },
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
ledgerEntrySchema.index({ wallet: 1, createdAt: 1 });
ledgerEntrySchema.index({ "ref.kind": 1, "ref.id": 1 });
// A Stripe webhook can arrive twice: a payment credits a wallet at most once.
ledgerEntrySchema.index(
  { "ref.id": 1 },
  { unique: true, partialFilterExpression: { type: "deposit" }, name: "one_deposit_per_payment" },
);

// Deletes stay possible: the demo reset removes seeded accounts' orders with their entries.
for (const op of ["updateOne", "updateMany", "findOneAndUpdate", "replaceOne"] as const) {
  ledgerEntrySchema.pre(op, () => {
    throw new Error("Ledger entries cannot be changed");
  });
}
ledgerEntrySchema.pre("save", function () {
  if (!this.isNew) throw new Error("Ledger entries cannot be changed");
});

export const LedgerEntry = model("LedgerEntry", ledgerEntrySchema);
