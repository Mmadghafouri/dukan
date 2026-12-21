import { model, Schema } from "mongoose";

export const WALLET_KINDS = ["user", "seller", "platform"] as const;
export type WalletKind = (typeof WALLET_KINDS)[number];

const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };

/**
 * A balance in cents. Only the ledger service changes it, in the same transaction as the entry,
 * so it always equals the sum of its ledger entries.
 */
const walletSchema = new Schema(
  {
    kind: { type: String, enum: WALLET_KINDS, required: true },
    // The User for a user wallet, the Store for a seller wallet; none for the platform.
    owner: { type: Schema.Types.ObjectId, default: null },
    availableCents: { type: Number, default: 0, validate: wholeNumber },
    // Seller earnings waiting for their return window to close.
    pendingCents: { type: Number, default: 0, validate: wholeNumber },
  },
  { timestamps: true },
);
walletSchema.index({ kind: 1, owner: 1 }, { unique: true });

export const Wallet = model("Wallet", walletSchema);
