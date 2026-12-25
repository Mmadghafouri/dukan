import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { clearsCatalog } from "../../lib/catalog-cache.js";
import { translatedSchema } from "../../lib/translated.js";

export const CONDITIONS = ["new", "used"] as const;
export const GRADES = ["like_new", "good", "fair"] as const;

const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };

const offerSchema = new Schema(
  {
    store: { type: Schema.Types.ObjectId, ref: "Store", required: true, index: true },
    variant: { type: Schema.Types.ObjectId, ref: "Variant", required: true, index: true },
    condition: { type: String, enum: CONDITIONS, required: true },
    // Used offers only.
    grade: { type: String, enum: GRADES },
    priceCents: { type: Number, required: true, min: 1, validate: wholeNumber },
    // The struck-through price.
    compareAtCents: { type: Number, validate: wholeNumber },
    stock: { type: Number, required: true, min: 0, validate: wholeNumber },
    // "Ships within 1 day".
    handlingDays: { type: Number, required: true, min: 1, validate: wholeNumber },
    // 0 for no seller warranty.
    warrantyMonths: { type: Number, default: 0, min: 0, validate: wholeNumber },
    // Used offers only: the seller's own photos and the condition note.
    photos: [String],
    note: translatedSchema,
    paused: { type: Boolean, default: false },
  },
  { timestamps: true },
);

offerSchema.pre("validate", function () {
  if (this.condition === "used" && !this.grade) {
    this.invalidate("grade", "A used offer needs a grade");
  }
  if (this.condition === "new" && (this.grade || this.photos.length || this.note)) {
    this.invalidate("condition", "Only a used offer has a grade, photos or a note");
  }
  if (this.compareAtCents != null && this.compareAtCents <= this.priceCents) {
    this.invalidate("compareAtCents", "The compare-at price must be above the price");
  }
});

offerSchema.plugin(clearsCatalog);
export const Offer = model("Offer", offerSchema);
export type OfferDoc = HydratedDocument<InferSchemaType<typeof offerSchema>>;
