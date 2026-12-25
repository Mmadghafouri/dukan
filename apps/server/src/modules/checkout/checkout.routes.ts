import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import type { Locale } from "../users/user.model.js";
import { json } from "../auth/auth.routes.js";
import { cartView, findCart } from "../cart/cart.js";
import { cartPackage } from "../cart/cart.routes.js";
import { checkDiscount } from "../discounts/discount.js";
import { Address } from "../addresses/address.model.js";
import { Order } from "../orders/order.model.js";
import { placeOrder, type Draft } from "../orders/place.js";
import { loadSettings } from "../settings/settings.model.js";
import { Store } from "../stores/store.model.js";
import { requireStripe } from "../../lib/stripe.js";
import { release, reserve } from "./reservation.js";
import { Reservation } from "./reservation.model.js";
import { Wallet } from "../wallets/wallet.model.js";
import { notify } from "../notifications/notify.js";

const quoteBody = z.object({
  code: z.string().trim().min(1).max(32).optional(),
  walletCents: z
    .int()
    .min(0)
    .optional()
    .meta({ description: "The most to take from the wallet; default the whole balance" }),
});
const quoteResponse = z
  .object({
    packages: z.array(
      cartPackage.extend({
        discountShareCents: z.int(),
        totalCents: z.int().meta({ description: "Items + shipping − the discount share" }),
      }),
    ),
    itemsTotalCents: z.int(),
    shippingCents: z.int(),
    discount: z.object({ code: z.string(), cents: z.int() }).optional(),
    totalCents: z.int(),
    wallet: z.object({
      balanceCents: z.int(),
      useCents: z.int().meta({ description: "Taken from the wallet" }),
    }),
    cardCents: z.int().meta({ description: "Left to pay by card" }),
  })
  .meta({ id: "CheckoutQuote" });
export type Quote = z.infer<typeof quoteResponse>;

/**
 * What the buyer's cart costs now: available lines only, by package, with the code's discount
 * split across packages, and how much the wallet and the card pay.
 */
export async function quote(
  user: Types.ObjectId,
  locale: Locale,
  { code, walletCents }: z.infer<typeof quoteBody>,
): Promise<Quote> {
  const view = await cartView(await findCart(user), locale);
  const packages = view.packages
    .map((p) => ({ ...p, items: p.items.filter((i) => i.available) }))
    .filter((p) => p.items.length > 0);
  if (packages.length === 0) throw new HttpError(409, "cart_empty", "The cart has nothing to buy");

  const applied =
    code &&
    (await checkDiscount(
      code,
      user,
      packages.map((p) => ({
        lines: p.items.map((i) => ({ offerId: i.offerId, totalCents: i.priceCents * i.quantity })),
      })),
      { firstOrder: !(await Order.exists({ user })) },
    ));
  const shaped = packages.map((p, i) => {
    const discountShareCents = applied ? applied.shares[i]! : 0;
    return { ...p, discountShareCents, totalCents: p.totalCents - discountShareCents };
  });
  const sum = (key: "itemsTotalCents" | "shippingCents" | "totalCents") =>
    shaped.reduce((total, p) => total + p[key], 0);
  const totalCents = sum("totalCents");

  const balanceCents =
    (await Wallet.findOne({ kind: "user", owner: user }).lean())?.availableCents ?? 0;
  const useCents = Math.min(walletCents ?? balanceCents, balanceCents, totalCents);
  return {
    packages: shaped,
    itemsTotalCents: sum("itemsTotalCents"),
    shippingCents: sum("shippingCents"),
    ...(applied && { discount: { code: applied.discount.code, cents: applied.discountCents } }),
    totalCents,
    wallet: { balanceCents, useCents },
    cardCents: totalCents - useCents,
  };
}

const payBody = quoteBody.extend({
  addressId: z.string().regex(/^[0-9a-f]{24}$/, "Not an address id"),
});
const payResponse = z
  .union([
    z.object({ orderNumber: z.string().meta({ description: "Paid by wallet: placed at once" }) }),
    z.object({
      clientSecret: z.string().meta({ description: "For Stripe's Payment Element" }),
      paymentIntentId: z.string(),
    }),
  ])
  .meta({ id: "CheckoutPayment" });

// Stripe's smallest card charge in US dollars.
const CARD_MINIMUM_CENTS = 50;

/** The order as it will be placed: the quote with the address and the commission snapshot. */
async function draftOrder(
  user: Types.ObjectId,
  locale: Locale,
  { addressId, ...body }: z.infer<typeof payBody>,
): Promise<Draft> {
  const address = await Address.findOne({ _id: addressId, user }).lean();
  if (!address) throw new HttpError(404, "not_found", "That address is not yours");
  const q = await quote(user, locale, body);
  if (q.cardCents > 0 && q.cardCents < CARD_MINIMUM_CENTS) {
    throw new HttpError(
      422,
      "card_minimum",
      "A card payment must be at least $0.50: take a little more or less from the wallet",
    );
  }
  const { commissionPercent } = await loadSettings();
  const stores = await Store.find({ slug: { $in: q.packages.map((p) => p.store.slug) } }).lean();
  const { label, fullName, phone, street, building, city, country, lat, lng } = address;
  return {
    user: String(user),
    address: { label, fullName, phone, street, building, city, country, lat, lng },
    discount: q.discount,
    itemsTotalCents: q.itemsTotalCents,
    shippingCents: q.shippingCents,
    totalCents: q.totalCents,
    walletCents: q.wallet.useCents,
    cardCents: q.cardCents,
    packages: q.packages.map((p) => {
      const store = stores.find((s) => s.slug === p.store.slug)!;
      // Dukan's own items: all of the price is platform revenue.
      const percent = store.isPlatform ? 100 : commissionPercent;
      return {
        store: String(store._id),
        storeSnapshot: {
          name: store.name,
          slug: p.store.slug,
          logo: p.store.logo,
          isPlatform: store.isPlatform,
        },
        items: p.items.map((i) => ({
          offer: i.offerId,
          productSlug: i.productSlug,
          title: i.title,
          image: i.image,
          options: i.options,
          condition: i.condition,
          grade: i.grade,
          priceCents: i.priceCents,
          quantity: i.quantity,
        })),
        itemsTotalCents: p.itemsTotalCents,
        shippingCents: p.shippingCents,
        discountShareCents: p.discountShareCents,
        commissionPercent: percent,
        commissionCents: Math.round((p.itemsTotalCents * percent) / 100),
      };
    }),
  };
}

export const checkoutRouter = Router();
checkoutRouter.use(requireAuth);

checkoutRouter.post("/quote", validate({ body: quoteBody }), async (req, res) => {
  res.json(await quote(req.user!._id, req.locale, req.body as z.infer<typeof quoteBody>));
});

checkoutRouter.post("/pay", validate({ body: payBody }), async (req, res) => {
  const user = req.user!._id;
  const draft = await draftOrder(user, req.locale, req.body as z.infer<typeof payBody>);
  const items = draft.packages.flatMap((p) =>
    p.items.map((i) => ({ offer: String(i.offer), quantity: i.quantity })),
  );
  let body: z.infer<typeof payResponse>;
  if (draft.cardCents === 0) {
    const ref = `wallet_${new Types.ObjectId()}`;
    await reserve(user, ref, items);
    let order: NonNullable<Awaited<ReturnType<typeof placeOrder>>>;
    try {
      order = (await placeOrder(draft, ref))!;
    } catch (err) {
      await release(ref);
      throw err;
    }
    body = { orderNumber: order.number };
    await notify(order.user, "order_placed", { order: order.number });
  } else {
    const intent = await requireStripe().paymentIntents.create({
      amount: draft.cardCents,
      currency: "usd",
      // Cards only, like the inline Payment Element; 3D Secure is Stripe's own pop-up.
      allowed_payment_method_types: ["card"],
      metadata: { purpose: "order", userId: String(user) },
    });
    // The webhook places the order from this draft once the card succeeds.
    await reserve(user, intent.id, items, draft);
    body = { clientSecret: intent.client_secret!, paymentIntentId: intent.id };
  }
  res.status(201).json(body);
});

const releaseBody = z.object({
  paymentIntentId: z.string().regex(/^pi_\w+$/, "Not a PaymentIntent id"),
});

/**
 * The card failed in the browser before Stripe charged it (so no payment_failed event comes):
 * cancel the payment so it can never succeed later, then put the held stock back at once.
 */
checkoutRouter.post("/release", validate({ body: releaseBody }), async (req, res) => {
  const { paymentIntentId } = req.body as z.infer<typeof releaseBody>;
  const hold = await Reservation.findOne({ ref: paymentIntentId, user: req.user!._id }).lean();
  if (!hold) throw new HttpError(404, "not_found", "No such payment");
  if (hold.status === "held") {
    try {
      await requireStripe().paymentIntents.cancel(paymentIntentId);
    } catch (err) {
      // Stripe refuses to cancel a payment that succeeded or is going through: keep the hold.
      // Anything else (network, keys) is a real error: the handler logs it and the hold stays.
      if ((err as { code?: string }).code !== "payment_intent_unexpected_state") throw err;
      throw new HttpError(409, "payment_done", "This payment went through; the order is coming");
    }
    await release(paymentIntentId);
  }
  res.status(204).end();
});

export const checkoutPaths: ZodOpenApiPathsObject = {
  "/api/checkout/quote": {
    post: {
      summary: "Price the cart for payment: packages, shipping, discount, wallet and card",
      description:
        "Free shipping is judged on each package's item total before the discount. The discount is split across the packages it applies to, in proportion to their totals.",
      requestBody: { content: json(quoteBody) },
      responses: {
        "200": { description: "The quote", content: json(quoteResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "409": errorResponse("Nothing in the cart can be bought (cart_empty)"),
        "422": errorResponse("The code can't be used here (invalid_code), with the reason"),
      },
    },
  },
  "/api/checkout/release": {
    post: {
      summary: "Give back the stock held for a card payment that failed in the browser",
      description:
        "Cancels the PaymentIntent so it can never succeed later, then releases its hold at once instead of after 15 minutes. Nothing to do if the hold was already released.",
      requestBody: { content: json(releaseBody) },
      responses: {
        "204": { description: "Released, or nothing was held" },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "404": errorResponse("Not the buyer's payment (not_found)"),
        "409": errorResponse("The payment already went through (payment_done)"),
        "503": errorResponse("Stripe is not set up (payments_off)"),
      },
    },
  },
  "/api/checkout/pay": {
    post: {
      summary: "Pay for the cart by wallet, card, or wallet then card",
      description:
        "Holds the stock for 15 minutes. Paid by wallet alone, the order is placed at once. With a card part, it answers a PaymentIntent client secret and Stripe's payment_intent.succeeded webhook places the order; if it can no longer be placed then, the card's money goes to the wallet.",
      requestBody: { content: json(payBody) },
      responses: {
        "201": { description: "Placed, or waiting for the card", content: json(payResponse) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "404": errorResponse("The address is not the buyer's (not_found)"),
        "409": errorResponse(
          "Nothing to buy (cart_empty), not enough stock (out_of_stock) or wallet money (insufficient_funds)",
        ),
        "422": errorResponse(
          "The code can't be used (invalid_code), or the card part is under $0.50 (card_minimum)",
        ),
        "503": errorResponse("Stripe is not set up (payments_off)"),
      },
    },
  },
};
