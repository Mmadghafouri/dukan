import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { clearsCatalog } from "../../lib/catalog-cache.js";
import { translatedSchema } from "../../lib/translated.js";

export const FIELD_KINDS = ["text", "number", "choice"] as const;

const choiceSchema = new Schema(
  { key: { type: String, required: true }, label: { type: translatedSchema, required: true } },
  { _id: false },
);

const fieldSchema = new Schema(
  {
    // Products and variants store their values under this key, so it never changes.
    key: { type: String, required: true },
    label: { type: translatedSchema, required: true },
    kind: { type: String, enum: FIELD_KINDS, required: true },
    // Number fields only, for example "mAh".
    unit: String,
    // Choice fields only.
    choices: { type: [choiceSchema], default: undefined },
    required: { type: Boolean, default: false },
    filter: { type: Boolean, default: false },
    translated: { type: Boolean, default: false },
    // The buyer picks this field on the product page (colour, storage); variants hold its value.
    axis: { type: Boolean, default: false },
    // Removing a field hides it; products keep their values.
    removed: { type: Boolean, default: false },
  },
  { _id: false },
);

const productTypeSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    fields: {
      type: [fieldSchema],
      validate: {
        validator: (fields: { key: string }[]) =>
          new Set(fields.map((f) => f.key)).size === fields.length,
        message: "Two fields have the same key",
      },
    },
  },
  { timestamps: true },
);

productTypeSchema.plugin(clearsCatalog);
export const ProductType = model("ProductType", productTypeSchema);
export type ProductTypeDoc = HydratedDocument<InferSchemaType<typeof productTypeSchema>>;

/** The fields the seller form, the spec table and the filters show. */
export const visibleFields = (type: Pick<ProductTypeDoc, "fields">) =>
  type.fields.filter((field) => !field.removed);
