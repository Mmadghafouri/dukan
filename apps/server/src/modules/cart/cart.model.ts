import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };

/** A signed-in buyer's cart; a guest's cart lives in the browser until it is merged. */
const cartSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    items: [
      new Schema(
        {
          offer: { type: Schema.Types.ObjectId, ref: "Offer", required: true },
          quantity: { type: Number, required: true, min: 1, validate: wholeNumber },
          // The price when the buyer last added or changed the line, to flag a change since.
          seenPriceCents: { type: Number, required: true, validate: wholeNumber },
          savedForLater: { type: Boolean, default: false },
        },
        { _id: false },
      ),
    ],
  },
  { timestamps: true },
);

export const Cart = model("Cart", cartSchema);
export type CartDoc = HydratedDocument<InferSchemaType<typeof cartSchema>>;
