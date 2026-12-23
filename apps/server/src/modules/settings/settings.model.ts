import { model, Schema } from "mongoose";

const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };

/** The platform settings the Super-admin changes. There is one document. */
const settingsSchema = new Schema(
  {
    _id: { type: String, default: "settings", enum: ["settings"] },
    // Taken from item prices only, never from shipping.
    commissionPercent: { type: Number, default: 5, min: 0, max: 100 },
    // Per package; free when the package's item total before any discount reaches the threshold.
    shippingFeeCents: { type: Number, default: 499, min: 0, validate: wholeNumber },
    freeShippingFromCents: { type: Number, default: 5000, min: 0, validate: wholeNumber },
    autoProcessing: { type: Boolean, default: true },
    autoProcessingSeconds: { type: Number, default: 10, min: 1, validate: wholeNumber },
  },
  { timestamps: true },
);

export const Settings = model("Settings", settingsSchema);

/** The settings, created with their defaults the first time. Never resets changed values. */
export const loadSettings = () =>
  Settings.findOneAndUpdate(
    { _id: "settings" },
    { $setOnInsert: { _id: "settings" } },
    { upsert: true, returnDocument: "after" },
  )
    .orFail()
    .lean();

export const SETTING_FIELDS = [
  "autoProcessing",
  "autoProcessingSeconds",
  "commissionPercent",
  "shippingFeeCents",
  "freeShippingFromCents",
] as const;

/** One saved change to one setting, for the Settings page's history. */
export const SettingsChange = model(
  "SettingsChange",
  new Schema(
    {
      field: { type: String, enum: SETTING_FIELDS, required: true },
      from: { type: Schema.Types.Mixed, required: true },
      to: { type: Schema.Types.Mixed, required: true },
      by: { type: Schema.Types.ObjectId, ref: "User", required: true },
    },
    { timestamps: { createdAt: true, updatedAt: false } },
  ).index({ createdAt: -1 }),
);
