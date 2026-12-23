import { model, Schema } from "mongoose";

export const MAX_LISTS = 20;
export const MAX_LIST_ITEMS = 100;

/**
 * A user's favorite list: the default Favorites, made on first use, or a named one. Each item keeps
 * the product's best price and whether it was in stock when it was added, to show what changed.
 */
const listSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
    isDefault: { type: Boolean, default: false },
    // Made on the first Share; anyone with it can view the list.
    shareToken: String,
    items: [
      new Schema(
        {
          product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
          // Unset when it had no offer in stock.
          addedPriceCents: Number,
          addedInStock: { type: Boolean, required: true },
          addedAt: { type: Date, required: true },
        },
        { _id: false },
      ),
    ],
  },
  { timestamps: true },
);
// One Favorites list per user.
listSchema.index(
  { user: 1, isDefault: 1 },
  { unique: true, partialFilterExpression: { isDefault: true } },
);
listSchema.index(
  { shareToken: 1 },
  { unique: true, partialFilterExpression: { shareToken: { $type: "string" } } },
);

export const List = model("List", listSchema);
