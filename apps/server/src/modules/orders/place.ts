import mongoose, { Types } from "mongoose";
import type Stripe from "stripe";
import { HttpError } from "../../middleware/errors.js";
import { Cart } from "../cart/cart.model.js";
import { claimHold, release } from "../checkout/reservation.js";
import { Reservation } from "../checkout/reservation.model.js";
import { Discount } from "../discounts/discount.model.js";
import { redeem } from "../discounts/discount.js";
import { creditDeposit } from "../wallets/deposits.js";
import { post, type Posting } from "../wallets/ledger.js";
import { nextOrderNumber, Order, Package } from "./order.model.js";
import { notify } from "../notifications/notify.js";
import { startProcessing } from "../../jobs/advance.js";

/** Everything needed to place an order, worked out when payment starts. Ids are strings. */
export type Draft = {
  user: string;
  address: Record<string, unknown>;
  discount?: { code: string; cents: number };
  itemsTotalCents: number;
  shippingCents: number;
  totalCents: number;
  walletCents: number;
  cardCents: number;
  packages: {
    store: string;
    storeSnapshot: { name: string; slug: string; logo?: string; isPlatform: boolean };
    // Copies of the cart lines (title, options, condition, grade, image, price, quantity).
    items: { offer: string; priceCents: number; quantity: number; [copy: string]: unknown }[];
    itemsTotalCents: number;
    shippingCents: number;
    discountShareCents: number;
    commissionPercent: number;
    commissionCents: number;
  }[];
};

/** A seller's pending earning: item total − commission + the full shipping fee. */
export const earningCents = (
  p: Pick<Draft["packages"][number], "itemsTotalCents" | "commissionCents" | "shippingCents">,
) => p.itemsTotalCents - p.commissionCents + p.shippingCents;

/** What an admin already refunded on a package; the seller's earning paid it. */
export const refundedCents = (p: { refunds?: { amountCents: number }[] }) =>
  (p.refunds ?? []).reduce((sum, r) => sum + r.amountCents, 0);

/** The ledger entries of a placed order: the wallet part, then each package's money. */
function postings(draft: Draft, number: string, packageIds: Types.ObjectId[]): Posting[] {
  const user = new Types.ObjectId(draft.user);
  const all: Posting[] = [
    {
      wallet: { kind: "user", owner: user },
      type: "order_payment",
      amountCents: -draft.walletCents,
      ref: { kind: "order", id: number },
    },
  ];
  draft.packages.forEach((p, i) => {
    const ref = { kind: "package" as const, id: String(packageIds[i]) };
    const platform = { kind: "platform" as const };
    all.push(
      // Dukan's own packages: the earning (the shipping; the items are its 100% commission)
      // is platform revenue at once, with no return-window wait.
      p.storeSnapshot.isPlatform
        ? { wallet: platform, type: "seller_earning", amountCents: p.shippingCents, ref }
        : {
            wallet: { kind: "seller", owner: new Types.ObjectId(p.store) },
            type: "seller_earning",
            bucket: "pending",
            amountCents: earningCents(p),
            ref,
          },
      { wallet: platform, type: "commission", amountCents: p.commissionCents, ref },
      // The platform pays the discount; the seller still gets their full price.
      { wallet: platform, type: "discount_cost", amountCents: -p.discountShareCents, ref },
    );
  });
  return all.filter((p) => p.amountCents !== 0);
}

/**
 * Places the order held under `holdRef`, in one transaction: the order, its packages, the code's
 * use and every ledger entry, the wallet debit included. Null if a repeat already placed it.
 * Throws 409 `out_of_stock` if a lapsed hold's stock is gone, and the ledger's or code's refusal.
 */
export async function placeOrder(draft: Draft, holdRef: string, paymentIntentId?: string) {
  const number = await nextOrderNumber();
  const user = new Types.ObjectId(draft.user);
  const order = await mongoose.connection.transaction(async (session) => {
    if (!(await claimHold(holdRef, session))) return null;
    const [placed] = await Order.create(
      [
        {
          number,
          user,
          address: draft.address,
          discount: draft.discount,
          itemsTotalCents: draft.itemsTotalCents,
          shippingCents: draft.shippingCents,
          totalCents: draft.totalCents,
          walletCents: draft.walletCents,
          cardCents: draft.cardCents,
          paymentIntentId,
        },
      ],
      { session },
    );
    const at = new Date();
    const packages = await Package.insertMany(
      draft.packages.map((p) => ({
        ...p,
        order: placed!._id,
        user,
        status: "paid",
        history: [{ status: "paid", at }],
      })),
      { session },
    );
    if (draft.discount) {
      const discount = await Discount.findOne({ code: draft.discount.code })
        .session(session)
        .orFail(new HttpError(422, "invalid_code", "That code isn’t valid."));
      await redeem(discount._id, user, number, session);
    }
    await post(
      postings(
        draft,
        number,
        packages.map((p) => p._id),
      ),
      session,
    );
    return placed!;
  });
  if (order) {
    // The bought lines leave the cart; Saved for later stays.
    const offers = draft.packages.flatMap((p) => p.items.map((i) => i.offer));
    await Cart.updateOne(
      { user },
      { $pull: { items: { offer: { $in: offers }, savedForLater: false } } },
    );
    for (const id of await Package.find({ order: order._id }).distinct("_id")) {
      await startProcessing("package", String(id), "paid");
    }
  }
  return order;
}

/**
 * The webhook's side of a card payment: places its order once, even after the hold ran out if
 * the stock is still there. If it can't be placed (stock gone, wallet or code used meanwhile),
 * the stock goes back and the card's money goes to the buyer's wallet, so nothing paid is lost.
 */
export async function placeCardOrder(intent: Stripe.PaymentIntent) {
  if (await Order.exists({ paymentIntentId: intent.id })) return;
  const hold = await Reservation.findOne({ ref: intent.id }).lean();
  if (!hold?.draft) return;
  try {
    const order = await placeOrder(hold.draft as Draft, intent.id, intent.id);
    const method = intent.payment_method;
    if (order) {
      await notify(
        order.user,
        "order_placed",
        { order: order.number },
        { paymentMethodId: typeof method === "string" ? method : method?.id },
      );
    }
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    await release(intent.id);
    await creditDeposit(intent);
  }
}
