import { model, Schema, type InferSchemaType } from "mongoose";
import { translatedSchema } from "../../lib/translated.js";
import { CONDITIONS, GRADES } from "../stores/offer.model.js";
import { LOCALES } from "../users/user.model.js";

export const MAX_REVIEW_PHOTOS = 5;
const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };

/**
 * A verified buyer's review of one delivered order line (a package and an offer in it). The
 * variant, store and condition are copies from the package, as bought.
 */
const reviewSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    package: { type: Schema.Types.ObjectId, ref: "Package", required: true },
    offer: { type: Schema.Types.ObjectId, ref: "Offer", required: true },
    // Unset when the offer was deleted before the review.
    variant: { type: Schema.Types.ObjectId, ref: "Variant" },
    options: [new Schema({ label: String, value: String }, { _id: false })],
    store: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    storeSnapshot: { name: String, slug: String },
    condition: { type: String, enum: CONDITIONS, required: true },
    grade: { type: String, enum: GRADES },
    stars: { type: Number, required: true, min: 1, max: 5, validate: wholeNumber },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    text: { type: String, required: true, trim: true, maxlength: 3000 },
    pros: [String],
    cons: [String],
    photos: {
      type: [String],
      validate: {
        validator: (photos: string[]) => photos.length <= MAX_REVIEW_PHOTOS,
        message: `Up to ${MAX_REVIEW_PHOTOS} photos`,
      },
    },
    // Unset when the buyer skipped "Would you recommend it?".
    recommend: Boolean,
    // The language of the page it was written on; unset on older reviews.
    lang: { type: String, enum: LOCALES },
    // Made when a reader presses Translate, kept per language; cleared when the review is edited.
    translations: {
      type: Map,
      of: new Schema(
        { title: String, text: String, pros: [String], cons: [String] },
        { _id: false },
      ),
    },
    // The store's public reply, translated like everything a seller writes.
    reply: new Schema(
      { text: { type: translatedSchema, required: true }, at: { type: Date, required: true } },
      { _id: false },
    ),
    likes: { type: Number, min: 0, default: 0 },
    dislikes: { type: Number, min: 0, default: 0 },
    // Set by a Super-admin (moderation); hidden reviews leave lists and totals.
    hidden: { type: Boolean, default: false },
    // When and why a moderator hid it, for the Recently hidden list.
    hiddenAt: Date,
    hiddenReason: String,
  },
  { timestamps: true },
);
// Once per order line.
reviewSchema.index({ package: 1, offer: 1 }, { unique: true });
reviewSchema.index({ product: 1, hidden: 1, createdAt: -1 });
reviewSchema.index({ store: 1, hidden: 1, createdAt: -1 });

export const Review = model("Review", reviewSchema);
export type ReviewShape = InferSchemaType<typeof reviewSchema>;
