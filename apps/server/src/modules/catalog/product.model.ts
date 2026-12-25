import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { clearsCatalog } from "../../lib/catalog-cache.js";
import { fillTranslations } from "../../lib/translate.js";
import { translatedSchema } from "../../lib/translated.js";
import { LOCALES } from "../users/user.model.js";

// Hidden: a live product an admin took out of the store; it shows again as it was.
export const PRODUCT_STATUSES = [
  "draft",
  "pending",
  "live",
  "rejected",
  "merged",
  "hidden",
] as const;

const productSchema = new Schema(
  {
    title: { type: translatedSchema, required: true },
    slug: { type: String, required: true, unique: true },
    description: translatedSchema,
    images: [String],
    brand: { type: Schema.Types.ObjectId, ref: "Brand", required: true, index: true },
    category: { type: Schema.Types.ObjectId, ref: "Category", required: true, index: true },
    // By field key of the category's product type: a number, a choice key, a string, or
    // { en, fa, ar, ckb, source, edited } for a translated text field.
    values: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: PRODUCT_STATUSES, default: "draft", index: true },
    // Shown on cards and used to sort; reviews and orders keep them up to date.
    rating: { type: Number, min: 0, max: 5, default: 0 },
    ratingCount: { type: Number, min: 0, default: 0 },
    // Ratings by star (index 0 is one star) and the "would recommend" answers, kept by reviews.
    stars: { type: [Number], default: () => [0, 0, 0, 0, 0] },
    recommendYes: { type: Number, min: 0, default: 0 },
    recommendCount: { type: Number, min: 0, default: 0 },
    soldCount: { type: Number, min: 0, default: 0 },
    // Times the product page was opened, for the "most viewed" sort.
    viewCount: { type: Number, min: 0, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // A seller's submission: live products of the same brand with a similar title, for the review.
    duplicates: { type: [{ type: Schema.Types.ObjectId, ref: "Product" }], default: undefined },
    rejectReason: String,
    // The existing product an admin merged it into.
    mergedInto: { type: Schema.Types.ObjectId, ref: "Product" },
  },
  { timestamps: true, minimize: false },
);

type Field = Parameters<typeof fillTranslations>[0];

// Translated text fields in values are plain objects, so their subdocument hook does not run:
// their empty languages are filled here, except those fixed by hand.
productSchema.pre("save", async function () {
  if (!this.isModified("values")) return;
  for (const value of Object.values((this.values ?? {}) as Record<string, unknown>)) {
    if (!value || typeof value !== "object" || !("source" in value)) continue;
    const field = value as Field;
    await fillTranslations(
      field,
      LOCALES.filter((l) => !field[l] && !field.edited?.includes(l)),
    );
  }
});

productSchema.index({ createdBy: 1, createdAt: -1 });

productSchema.plugin(clearsCatalog);
export const Product = model("Product", productSchema);
export type ProductDoc = HydratedDocument<InferSchemaType<typeof productSchema>>;
