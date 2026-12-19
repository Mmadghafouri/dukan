import { model, Schema } from "mongoose";
import { translatedSchema } from "../../lib/translated.js";

export const SECTIONS = [
  "categories",
  "trust",
  "flash_deals",
  "used_deals",
  "best_sellers",
  "fashion",
  "new_arrivals",
  "category_rail",
  "recently_viewed",
  "top_brands",
] as const;

const product = { type: Schema.Types.ObjectId, ref: "Product", required: true };

/** What the home page shows, in order. There is one document. */
const homeContentSchema = new Schema({
  _id: { type: String, default: "home", enum: ["home"] },
  slides: [
    new Schema({ title: { type: translatedSchema, required: true }, product }, { _id: false }),
  ],
  sections: [
    new Schema(
      {
        type: { type: String, enum: SECTIONS, required: true },
        // A category rail's category slug.
        category: {
          type: String,
          required: function (this: { type?: string }) {
            return this.type === "category_rail";
          },
        },
      },
      { _id: false },
    ),
  ],
  flashDeals: {
    endsAt: { type: Date, required: true },
    products: [product],
  },
});

export const HomeContent = model("HomeContent", homeContentSchema);
