import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { ADDRESS_LABELS } from "../addresses/address.model.js";
import { CONDITIONS, GRADES } from "../stores/offer.model.js";

export const PACKAGE_STATUSES = [
  "paid",
  "checking",
  "sending",
  "delivered",
  "cancelled",
  "return_requested",
  "returned",
] as const;
export type PackageStatus = (typeof PACKAGE_STATUSES)[number];
export const RETURN_REASONS = [
  "changed_mind",
  "damaged",
  "not_as_described",
  "wrong_item",
] as const;

export const REFUND_REASONS = ["returned", "damaged", "goodwill"] as const;

export const RETURN_STATUSES = ["pending", "approved", "refunded", "rejected"] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };
const cents = { type: Number, required: true, min: 0, validate: wholeNumber };

/** One checkout: the buyer, where it goes and how it was paid. Its packages hold the items. */
const orderSchema = new Schema(
  {
    number: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // A copy, so editing or deleting the address later leaves the order as it was.
    address: {
      label: { type: String, enum: ADDRESS_LABELS },
      fullName: String,
      phone: String,
      street: String,
      building: String,
      city: String,
      country: String,
      lat: Number,
      lng: Number,
    },
    discount: { type: { code: String, cents }, default: undefined },
    itemsTotalCents: cents,
    shippingCents: cents,
    totalCents: cents,
    walletCents: cents,
    cardCents: cents,
    paymentIntentId: String,
  },
  { timestamps: true },
);
orderSchema.index({ user: 1, createdAt: -1 });
// The same payment can be confirmed twice (a reloaded return page): it places one order at most.
orderSchema.index(
  { paymentIntentId: 1 },
  { unique: true, partialFilterExpression: { paymentIntentId: { $type: "string" } } },
);

/** The part of an order one store sends. Prices, names and the commission rate are copies. */
const packageSchema = new Schema(
  {
    order: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    store: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    storeSnapshot: { name: String, slug: String, logo: String, isPlatform: Boolean },
    items: [
      new Schema(
        {
          offer: { type: Schema.Types.ObjectId, ref: "Offer", required: true },
          productSlug: String,
          // shortcut: title and options are kept in the buyer's language at checkout; keep all
          // four when the seller panel (phase 8) needs them in the seller's.
          title: String,
          image: String,
          options: [new Schema({ label: String, value: String }, { _id: false })],
          condition: { type: String, enum: CONDITIONS },
          grade: { type: String, enum: GRADES },
          priceCents: cents,
          quantity: { type: Number, required: true, min: 1, validate: wholeNumber },
        },
        { _id: false },
      ),
    ],
    itemsTotalCents: cents,
    shippingCents: cents,
    discountShareCents: cents,
    commissionPercent: { type: Number, required: true, min: 0, max: 100 },
    commissionCents: cents,
    status: { type: String, enum: PACKAGE_STATUSES, default: "paid" },
    history: [
      new Schema(
        {
          status: { type: String, enum: PACKAGE_STATUSES },
          at: Date,
          // Who moved it by hand (buyer, seller or admin); none for auto-processing and checkout.
          by: { type: Schema.Types.ObjectId, ref: "User" },
        },
        { _id: false },
      ),
    ],
    // An admin's refunds to the buyer's wallet, taken from the seller's earning.
    refunds: [
      new Schema(
        {
          amountCents: { type: Number, required: true, min: 1, validate: wholeNumber },
          reason: { type: String, enum: REFUND_REASONS, required: true },
          at: { type: Date, required: true },
          by: { type: Schema.Types.ObjectId, ref: "User", required: true },
        },
        { _id: false },
      ),
    ],
    deliveredAt: Date,
    // The buyer's return request, moved Pending → Approved → Refunded by auto-processing.
    returnRequest: {
      type: {
        reason: { type: String, enum: RETURN_REASONS, required: true },
        details: String,
        photos: [String],
        at: { type: Date, required: true },
        status: { type: String, enum: RETURN_STATUSES, default: "pending" },
        rejectReason: String,
        history: [
          new Schema({ status: { type: String, enum: RETURN_STATUSES }, at: Date }, { _id: false }),
        ],
      },
      default: undefined,
    },
    // Delivery + 7 days: when the seller's pending earning becomes available (phase 6).
    earningAvailableAt: Date,
    // When the pending earning moved to available (6.17); unset while it waits.
    earningReleasedAt: Date,
  },
  { timestamps: true },
);

// The buyer's delivered items (reviews to write, "bought it" answer badges)
packageSchema.index({ user: 1, deliveredAt: -1 });
// A store's packages, newest first (seller pages and dashboard); also serves `store` alone
packageSchema.index({ store: 1, createdAt: -1 });
// The hourly earnings release: delivered packages whose wait has passed
packageSchema.index({ status: 1, earningAvailableAt: 1 });
// Return requests for the admin's Requests page
packageSchema.index(
  { "returnRequest.status": 1 },
  { partialFilterExpression: { returnRequest: { $exists: true } } },
);

export const Order = model("Order", orderSchema);
export const Package = model("Package", packageSchema);
export type PackageDoc = HydratedDocument<InferSchemaType<typeof packageSchema>>;
/** The next order number, SA-10001 up. Numbers skipped by a failed checkout stay unused. */
export const Counter = model("Counter", new Schema({ _id: String, seq: Number }));
export async function nextOrderNumber() {
  const counter = await Counter.findOneAndUpdate(
    { _id: "order" },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" },
  ).orFail();
  return `SA-${10000 + counter.seq!}`;
}
