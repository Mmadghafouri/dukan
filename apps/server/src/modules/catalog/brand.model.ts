import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { clearsCatalog } from "../../lib/catalog-cache.js";

const brandSchema = new Schema(
  {
    // A brand name is the same in every language.
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    logo: String,
    categories: [{ type: Schema.Types.ObjectId, ref: "Category" }],
    // Switched off by an admin: left out of the brand lists; its products stay.
    hidden: { type: Boolean, default: false },
  },
  { timestamps: true },
);

brandSchema.plugin(clearsCatalog);
export const Brand = model("Brand", brandSchema);
export type BrandDoc = HydratedDocument<InferSchemaType<typeof brandSchema>>;
