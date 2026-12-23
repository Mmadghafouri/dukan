import mongoose, { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { COUNTRIES, Store } from "../stores/store.model.js";
import { LOCALES, User } from "../users/user.model.js";

export const SELLER_REQUEST_STATUSES = ["pending", "approved", "rejected"] as const;
export const SELL_CONDITIONS = ["new", "used", "both"] as const;
export const STARTING_SIZES = ["1-20", "21-100", "100+"] as const;
export { COUNTRIES };
export const ID_TYPES = ["national_id", "passport"] as const;
export const BANKS = ["rafidain", "rasheed", "tbi", "kib"] as const;

/** A Become a seller request: the five parts of A v2 · Become a seller. */
const sellerRequestSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: SELLER_REQUEST_STATUSES, default: "pending" },
    rejectReason: String,
    history: [
      new Schema(
        { status: { type: String, enum: SELLER_REQUEST_STATUSES }, at: Date },
        { _id: false },
      ),
    ],
    // The language the description was written in.
    locale: { type: String, enum: LOCALES, default: "en" },
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 40 },
    logo: { type: String, required: true },
    description: { type: String, required: true, trim: true, minlength: 20, maxlength: 160 },
    categories: {
      type: [{ type: Schema.Types.ObjectId, ref: "Category" }],
      validate: { validator: (v: unknown[]) => v.length >= 1 && v.length <= 3 },
    },
    condition: { type: String, enum: SELL_CONDITIONS, required: true },
    startingSize: { type: String, enum: STARTING_SIZES, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    country: { type: String, enum: COUNTRIES, required: true },
    city: { type: String, required: true },
    // The document photos are checked and thrown away: only that they were given is kept.
    identity: {
      type: { type: String, enum: ID_TYPES, required: true },
      numberLast4: { type: String, required: true },
      provided: { type: Boolean, required: true },
    },
    payout: {
      holder: { type: String, required: true },
      bank: { type: String, enum: BANKS, required: true },
      iban: { type: String, required: true },
    },
    // The store made on approval.
    store: { type: Schema.Types.ObjectId, ref: "Store" },
  },
  { timestamps: true },
);
// One open request per account.
sellerRequestSchema.index(
  { user: 1 },
  { unique: true, partialFilterExpression: { status: "pending" }, name: "one_open_request" },
);
sellerRequestSchema.index({ user: 1, createdAt: -1 });

export const SellerRequest = model("SellerRequest", sellerRequestSchema);
export type SellerRequestDoc = HydratedDocument<InferSchemaType<typeof sellerRequestSchema>>;

/**
 * Pending → Approved, in one transaction: opens the store (its link made from the name) and adds
 * the Seller role. Returns the request, or null if it was no longer pending.
 */
export function approveSellerRequest(id: string) {
  return mongoose.connection.transaction(async (session) => {
    const request = await SellerRequest.findOneAndUpdate(
      { _id: id, status: "pending" },
      { status: "approved", $push: { history: { status: "approved", at: new Date() } } },
      { session, returnDocument: "after" },
    );
    if (!request) return null;
    const [store] = await Store.create(
      [
        {
          name: request.name,
          logo: request.logo,
          city: request.city,
          country: request.country,
          email: request.email,
          phone: request.phone,
          categories: request.categories,
          description: { [request.locale]: request.description, source: request.locale },
          owner: request.user,
        },
      ],
      { session },
    );
    request.store = store!._id;
    await request.save({ session });
    await User.updateOne({ _id: request.user }, { $addToSet: { roles: "seller" } }, { session });
    return request;
  });
}
