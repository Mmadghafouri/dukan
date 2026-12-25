import { model, Schema } from "mongoose";

export const DISCOUNT_KINDS = ["percent", "fixed"] as const;
export const DISCOUNT_SCOPES = ["cart", "category", "product", "store"] as const;

const wholeNumber = { validator: Number.isInteger, message: "{PATH} must be a whole number" };
const count = { type: Number, min: 1, validate: wholeNumber };

/** A code the Super-admin makes. The platform pays the discount, never the seller. */
const discountSchema = new Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      match: /^[A-Z0-9]{4,16}$/,
    },
    kind: { type: String, enum: DISCOUNT_KINDS, required: true },
    // Percent codes: how much off, and an optional cap in cents.
    percent: { type: Number, min: 1, max: 100, validate: wholeNumber },
    maxCents: { type: Number, min: 1, validate: wholeNumber },
    // Fixed codes: the amount off.
    amountCents: { type: Number, min: 1, validate: wholeNumber },
    // A category scope includes its subcategories. No id for the whole cart.
    scope: {
      kind: { type: String, enum: DISCOUNT_SCOPES, default: "cart" },
      id: { type: Schema.Types.ObjectId },
    },
    // The order's item total before the discount, across every package.
    minTotalCents: { type: Number, default: 0, min: 0, validate: wholeNumber },
    startsAt: { type: Date, required: true },
    // The first moment it no longer works; none for no end.
    endsAt: Date,
    maxUses: count,
    maxUsesPerUser: count,
    firstOrderOnly: { type: Boolean, default: false },
    // The admin's on/off switch: off is Paused.
    active: { type: Boolean, default: true },
    // Listed in the Deals banner while it works (GET /api/discounts/featured).
    showOnDeals: { type: Boolean, default: false },
    usedCount: { type: Number, default: 0, min: 0, validate: wholeNumber },
  },
  { timestamps: true },
);

discountSchema.pre("validate", function () {
  if (this.kind === "percent" && (!this.percent || this.amountCents != null)) {
    this.invalidate("percent", "A percent code needs a percent and no amount");
  }
  if (
    this.kind === "fixed" &&
    (!this.amountCents || this.percent != null || this.maxCents != null)
  ) {
    this.invalidate("amountCents", "A fixed code needs an amount and no percent or cap");
  }
  if ((this.scope?.kind ?? "cart") !== "cart" && !this.scope?.id) {
    this.invalidate("scope.id", "A category, product or store code needs what it applies to");
  }
  if (this.endsAt && this.endsAt <= this.startsAt) {
    this.invalidate("endsAt", "The end must be after the start");
  }
});

export const Discount = model("Discount", discountSchema);

/** One use of a code by an order, for the per-user limit. */
const redemptionSchema = new Schema(
  {
    discount: { type: Schema.Types.ObjectId, ref: "Discount", required: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    order: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
redemptionSchema.index({ discount: 1, user: 1 });
redemptionSchema.index({ discount: 1, order: 1 }, { unique: true });

export const Redemption = model("Redemption", redemptionSchema);
