import { Router } from "express";
import type { Types } from "mongoose";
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
import { Wallet } from "../wallets/wallet.model.js";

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

  // shortcut: no orders exist yet, so every buyer counts as on a first order; 5.11 checks Order.
  const applied =
    code &&
    (await checkDiscount(
      code,
      user,
      packages.map((p) => ({
        lines: p.items.map((i) => ({ offerId: i.offerId, totalCents: i.priceCents * i.quantity })),
      })),
      { firstOrder: true },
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

export const checkoutRouter = Router();
checkoutRouter.use(requireAuth);

checkoutRouter.post("/quote", validate({ body: quoteBody }), async (req, res) => {
  res.json(await quote(req.user!._id, req.locale, req.body as z.infer<typeof quoteBody>));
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
};
