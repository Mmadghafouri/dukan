import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

export const ROLES = ["user", "seller", "superadmin"] as const;
export type Role = (typeof ROLES)[number];
export const LOCALES = ["en", "fa", "ar", "ckb"] as const;
export type Locale = (typeof LOCALES)[number];

// Email, Google id and Telegram id are each optional but unique when present.
const uniqueWhenSet = (field: string) => ({
  unique: true,
  partialFilterExpression: { [field]: { $type: "string" } },
});

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    // Telegram-only accounts have no email.
    email: { type: String, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    passwordHash: { type: String, select: false },
    roles: { type: [{ type: String, enum: ROLES }], default: ["user"] },
    locale: { type: String, enum: LOCALES, default: "en" },
    avatarUrl: String,
    blocked: { type: Boolean, default: false },
    blockReason: String,
    googleId: String,
    telegramId: String,
    isSeed: { type: Boolean, default: false },
    isOwner: { type: Boolean, default: false },
    // Newest first, at most 10.
    recentSearches: { type: [String], default: [] },
    lastActiveAt: Date,
    // Access tokens issued before this date are refused (see endAllSessions).
    sessionsRevokedAt: Date,
    // Which notifications reach the user; Security has no switch (always on). Defaults as on
    // A v2 · Notifications: everything on except Promotions in the app.
    notificationPrefs: {
      inApp: {
        orders: { type: Boolean, default: true },
        payments: { type: Boolean, default: true },
        requests: { type: Boolean, default: true },
        reviews: { type: Boolean, default: true },
        price_drops: { type: Boolean, default: true },
        promotions: { type: Boolean, default: false },
      },
      email: {
        orders: { type: Boolean, default: true },
        requests: { type: Boolean, default: true },
      },
    },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, uniqueWhenSet("email"));
userSchema.index({ googleId: 1 }, uniqueWhenSet("googleId"));
userSchema.index({ telegramId: 1 }, uniqueWhenSet("telegramId"));

export const User = model("User", userSchema);
export type UserDoc = HydratedDocument<InferSchemaType<typeof userSchema>>;
