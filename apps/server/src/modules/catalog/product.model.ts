import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { translatedSchema } from "../../lib/translated.js";

export const PRODUCT_STATUSES = ["draft", "pending", "live", "rejected", "merged"] as const;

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
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, minimize: false },
);

export const Product = model("Product", productSchema);
export type ProductDoc = HydratedDocument<InferSchemaType<typeof productSchema>>;
