import { model, Schema } from "mongoose";

export const RESERVATION_STATUSES = ["held", "released", "used"] as const;

/** Stock taken off offers while a buyer pays; put back unless the order is placed. */
const reservationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // What the hold is for: the PaymentIntent id for card payments.
    ref: { type: String, required: true, unique: true },
    items: [
      new Schema(
        {
          offer: { type: Schema.Types.ObjectId, ref: "Offer", required: true },
          quantity: { type: Number, required: true, min: 1 },
        },
        { _id: false },
      ),
    ],
    status: { type: String, enum: RESERVATION_STATUSES, default: "held" },
    expiresAt: { type: Date, required: true },
    // A card payment's order, placed by the webhook once the card succeeds.
    draft: Schema.Types.Mixed,
  },
  { timestamps: true },
);
reservationSchema.index({ status: 1, expiresAt: 1 });

export const Reservation = model("Reservation", reservationSchema);
