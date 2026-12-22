import { model, Schema } from "mongoose";

export const ADDRESS_LABELS = ["home", "work", "other"] as const;

/** A buyer's delivery address, picked on the map; one of them is the default. */
const addressSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    label: { type: String, enum: ADDRESS_LABELS, required: true },
    fullName: { type: String, required: true },
    phone: { type: String, required: true },
    street: { type: String, required: true },
    building: String,
    city: { type: String, required: true },
    country: { type: String, required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const Address = model("Address", addressSchema);
