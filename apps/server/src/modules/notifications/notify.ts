import type { Types } from "mongoose";
import { sendMail } from "../../lib/mailer.js";
import { pushTo } from "../../lib/pusher.js";
import { orderPlacedMail } from "../orders/order-email.js";
import { Order, Package } from "../orders/order.model.js";
import { User, type UserDoc } from "../users/user.model.js";
import { noticeMail } from "./notice-email.js";
import {
  EMAIL_CATEGORIES,
  KINDS,
  linkFor,
  Notification,
  notificationView,
  type Category,
  type Kind,
  type NotificationData,
} from "./notification.model.js";

type Prefs = NonNullable<UserDoc["notificationPrefs"]>;

/** Whether the user sees this category in the app. Security has no switch. */
export const wantsInApp = (prefs: Prefs | undefined, category: Category) =>
  category === "security" || prefs?.inApp?.[category] !== false;

/** Whether the user gets an email copy. Only Orders, Requests and Security have them. */
export function wantsEmail(prefs: Prefs | undefined, category: Category) {
  if (category === "security") return true;
  const emailable = (EMAIL_CATEGORIES as readonly Category[]).includes(category);
  return emailable && prefs?.email?.[category as (typeof EMAIL_CATEGORIES)[number]] !== false;
}

/**
 * Tells a user something happened: a notification in the app and, for Orders, Requests and
 * Security, an email copy, each as the user's switches allow. Never throws: what happened
 * already happened. `paymentMethodId` is only for the order confirmation's card line.
 */
const later = new Set<Promise<void>>();

/**
 * Raises a notice without holding up the answer: its email can take seconds over Gmail (a
 * sign-in waited about 4 s for "New sign-in"). notify logs its own errors, so nothing is thrown.
 * shortcut: a notice still on its way is lost if the server stops that second; move it to a QStash
 * job if that matters.
 */
export function notifyLater(...args: Parameters<typeof notify>) {
  const job: Promise<void> = notify(...args).finally(() => later.delete(job));
  later.add(job);
}

/** Resolves once every notice raised with notifyLater has finished (tests wait for it). */
export const noticesSettled = () => Promise.all(later);

export async function notify(
  userId: Types.ObjectId,
  kind: Kind,
  data: NotificationData,
  { paymentMethodId }: { paymentMethodId?: string } = {},
) {
  try {
    const user = await User.findById(userId);
    if (!user) return;
    const category = KINDS[kind];
    const prefs = user.notificationPrefs ?? undefined;
    if (wantsInApp(prefs, category)) {
      const notice = await Notification.create({
        user: userId,
        category,
        kind,
        data,
        link: linkFor(kind, data),
      });
      await pushTo(userId, "notification", notificationView(notice));
    } else {
      // No notice, but the user's open screens still refresh (an order's timeline, the wallet).
      await pushTo(userId, "changed", { kind, category });
    }
    if (!user.email || !wantsEmail(prefs, category)) return;
    const order =
      kind === "order_placed" ? await Order.findOne({ number: String(data.order) }) : null;
    const mail = order
      ? await orderPlacedMail(order, user, paymentMethodId)
      : await noticeMail(kind, user, data);
    // shortcut: sent while the user waits (about a second over Gmail); move to a QStash job if
    // it feels slow.
    if (mail) await sendMail(mail);
  } catch (err) {
    console.error(`[notify] ${kind} for ${userId} failed`, err);
  }
}

/** What a package's notifications name: its order, its number in the order, store and first item. */
export async function packageData(packageId: Types.ObjectId | string): Promise<NotificationData> {
  const pkg = await Package.findById(packageId).orFail();
  const [order, ids] = await Promise.all([
    Order.findById(pkg.order).orFail(),
    Package.find({ order: pkg.order }).sort({ _id: 1 }).distinct("_id"),
  ]);
  return {
    order: order.number,
    packageId: String(pkg._id),
    package: ids.findIndex((id) => id.equals(pkg._id)) + 1,
    store: pkg.storeSnapshot?.name ?? "",
    item: pkg.items[0]?.title ?? "",
  };
}
