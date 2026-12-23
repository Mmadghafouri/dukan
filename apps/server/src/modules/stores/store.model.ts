import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { slugify } from "../../lib/slug.js";
import { translatedSchema } from "../../lib/translated.js";

const storeSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 40 },
    // Made from the name when the store is created; a later rename keeps the link working.
    slug: { type: String, unique: true, immutable: true },
    logo: String,
    city: String,
    // The About text of the store page.
    description: translatedSchema,
    startedAt: { type: Date, default: Date.now },
    // Only the built-in Dukan store has no owner.
    owner: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: function (this: { isPlatform?: boolean }) {
        return !this.isPlatform;
      },
    },
    isPlatform: { type: Boolean, default: false },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    ratingCount: { type: Number, min: 0, default: 0 },
    // The share of reviewers who would recommend it.
    happyPercent: { type: Number, min: 0, max: 100, default: 0 },
    // As on products: ratings by star and "would recommend" answers, kept by reviews.
    stars: { type: [Number], default: () => [0, 0, 0, 0, 0] },
    recommendYes: { type: Number, min: 0, default: 0 },
    recommendCount: { type: Number, min: 0, default: 0 },
    // shortcut: a seeded figure, like soldCount; count cancelled packages when orders keep store
    // totals (seller panel, phase 8).
    cancelPercent: { type: Number, min: 0, max: 100, default: 0 },
    soldCount: { type: Number, min: 0, default: 0 },
    // How fast the seller usually answers; not known for a new store.
    replyHours: { type: Number, min: 0 },
  },
  { timestamps: true },
);

// One store per account, and one Dukan store.
storeSchema.index(
  { owner: 1 },
  { unique: true, partialFilterExpression: { owner: { $type: "objectId" } } },
);
storeSchema.index(
  { isPlatform: 1 },
  { unique: true, partialFilterExpression: { isPlatform: true } },
);

storeSchema.pre("save", async function () {
  if (this.slug) return;
  // A name of only symbols leaves nothing to make a slug from.
  const base = slugify(this.name) || "store";
  let slug = base;
  for (let n = 2; await Store.exists({ slug }); n++) slug = `${base}-${n}`;
  this.slug = slug;
});

export const Store = model("Store", storeSchema);
export type StoreDoc = HydratedDocument<InferSchemaType<typeof storeSchema>>;
