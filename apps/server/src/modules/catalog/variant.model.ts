import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { clearsCatalog } from "../../lib/catalog-cache.js";

const variantSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    // Choice key by axis field key, for example { colour: "graphite", storage: "256gb" }.
    // Empty for a product with nothing to pick.
    axes: {
      type: Schema.Types.Mixed,
      default: {},
      // MongoDB compares objects in key order, so the unique index needs one fixed order.
      set: (axes: Record<string, string>) =>
        Object.fromEntries(Object.entries(axes).sort(([a], [b]) => (a < b ? -1 : 1))),
    },
    // The one of the product's pictures that shows this variant, such as its colour.
    image: String,
    sku: { type: String, required: true, unique: true },
    // The maker's barcode (EAN or UPC), when the seller gave one; sellers search by it.
    barcode: { type: String, trim: true, index: true },
  },
  { timestamps: true, minimize: false },
);

variantSchema.index({ product: 1, axes: 1 }, { unique: true });

variantSchema.plugin(clearsCatalog);
export const Variant = model("Variant", variantSchema);
export type VariantDoc = HydratedDocument<InferSchemaType<typeof variantSchema>>;
