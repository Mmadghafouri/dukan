import { model, Schema } from "mongoose";

/** The notification center's categories (PRD, Notification center). Security is always on. */
export const CATEGORIES = [
  "orders",
  "payments",
  "requests",
  "reviews",
  "price_drops",
  "promotions",
  "security",
] as const;
export type Category = (typeof CATEGORIES)[number];

/** The categories a user can switch off in the app: all but Security. */
export const IN_APP_CATEGORIES = CATEGORIES.filter((c) => c !== "security") as Exclude<
  Category,
  "security"
>[];
/** The categories with email copies; Security's are always sent. */
export const EMAIL_CATEGORIES = ["orders", "requests"] as const;

/**
 * What happened, with its category. The website words each kind from its `data` in the reader's
 * language (decided by the owner, 23 Dec 2026); emails are worded on the server.
 */
export const KINDS = {
  order_placed: "orders",
  package_checking: "orders",
  package_sent: "orders",
  package_delivered: "orders",
  package_cancelled: "orders",
  return_requested: "orders",
  return_approved: "orders",
  return_refunded: "orders",
  seller_approved: "requests",
  admin_approved: "requests",
  seller_rejected: "requests",
  admin_rejected: "requests",
  category_added: "requests",
  category_rejected: "requests",
  return_rejected: "orders",
  withdrawal_rejected: "payments",
  // A moderator hid the user's review or question and warned them; always sent, like Security.
  post_warned: "security",
  deposit_added: "payments",
  earning_released: "payments",
  withdrawal_paid: "payments",
  product_live: "requests",
  price_drop: "price_drops",
  question_asked: "reviews",
  question_answered: "reviews",
  new_sign_in: "security",
  password_changed: "security",
} as const satisfies Record<string, Category>;
export type Kind = keyof typeof KINDS;

export type NotificationData = Record<string, string | number>;

/** Where a notification opens. */
export function linkFor(kind: Kind, data: NotificationData) {
  if (kind === "deposit_added" || kind === "return_refunded") return "/account/wallet";
  if (kind === "seller_approved") return "/seller/dashboard";
  if (kind === "seller_rejected" || kind === "admin_rejected") return "/account/requests";
  if (kind === "category_added" || kind === "category_rejected") return "/seller/products";
  if (kind === "earning_released" || kind === "withdrawal_paid" || kind === "withdrawal_rejected") {
    return "/seller/wallet";
  }
  if (kind === "post_warned") {
    return data.post === "question" ? "/account/questions" : "/account/reviews";
  }
  if (kind === "product_live" || kind === "price_drop") return `/p/${data.product}`;
  if (kind === "admin_approved") return "/admin";
  if (KINDS[kind] === "reviews") return `/p/${data.product}#questions`;
  if (KINDS[kind] === "security") return "/account/profile";
  return `/account/orders/${data.order}`;
}

const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    kind: { type: String, enum: Object.keys(KINDS), required: true },
    data: { type: Schema.Types.Mixed, default: {} },
    link: { type: String, required: true },
    readAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
);
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, readAt: 1 });

export const Notification = model("Notification", notificationSchema);

/** A notification as the API sends it, in the list and live over Pusher. */
export const notificationView = (n: InstanceType<typeof Notification>) => ({
  id: String(n._id),
  category: n.category,
  kind: n.kind as Kind,
  data: n.data as NotificationData,
  link: n.link,
  read: !!n.readAt,
  createdAt: n.createdAt.toISOString(),
});
