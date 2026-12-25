import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { CONDITIONS, GRADES } from "../stores/offer.model.js";
import { addItem, cartView, findCart, MAX_LINES, setQuantity } from "./cart.js";
import { Cart } from "./cart.model.js";

const offerId = z.string().regex(/^[0-9a-f]{24}$/, "Not an offer id");
const quantity = z.int().min(1).max(999);

const addBody = z.object({ offerId, quantity: quantity.default(1) });
const itemParams = z.object({ offerId });
const patchBody = z
  .object({ quantity: quantity.optional(), savedForLater: z.boolean().optional() })
  .refine((b) => b.quantity !== undefined || b.savedForLater !== undefined, {
    message: "Send a quantity or savedForLater",
  });
const mergeBody = z.object({
  items: z.array(z.object({ offerId, quantity })).max(MAX_LINES),
});
const previewBody = z.object({
  items: z
    .array(
      z.object({
        offerId,
        quantity,
        seenPriceCents: z.int().min(0).meta({ description: "The price when it was added" }),
        savedForLater: z.boolean().default(false),
      }),
    )
    .max(MAX_LINES),
});

const line = z.object({
  offerId: z.string(),
  productSlug: z.string(),
  title: z.string(),
  storeName: z.string().meta({ description: "For Saved for later lines, which have no package" }),
  image: z.string().optional(),
  options: z
    .array(z.object({ label: z.string(), value: z.string() }))
    .meta({ description: "The variant's picked choices, such as Colour: Graphite" }),
  condition: z.enum(CONDITIONS),
  grade: z.enum(GRADES).optional(),
  priceCents: z.int(),
  compareAtCents: z.int().optional(),
  stock: z.int(),
  handlingDays: z.int(),
  quantity: z.int(),
  available: z
    .boolean()
    .meta({ description: "False when sold out, paused or the product is hidden" }),
  priceWasCents: z
    .int()
    .optional()
    .meta({ description: "The price when last added or changed, if it has changed since" }),
  stockShort: z.boolean().meta({ description: "Fewer in stock now than the quantity" }),
});
/** One future package: a store's lines, with its shipping. The checkout quote extends it. */
export const cartPackage = z.object({
  store: z.object({
    slug: z.string(),
    name: z.string(),
    logo: z.string().optional(),
    rating: z.number(),
  }),
  items: z.array(line),
  itemsTotalCents: z.int().meta({ description: "Available lines only" }),
  shippingCents: z.int(),
  totalCents: z.int(),
});
const cartResponse = z
  .object({
    packages: z.array(cartPackage),
    saved: z.array(line).meta({ description: "Saved for later, outside the totals" }),
    count: z.int().meta({ description: "Available items in the cart, for the badge" }),
    itemsTotalCents: z.int(),
    shippingCents: z.int(),
    totalCents: z.int(),
    freeShippingFromCents: z.int(),
  })
  .meta({ id: "Cart" });

export const cartRouter = Router();

// A guest's cart lives in their browser; this only shapes it like a saved one, and keeps nothing.
cartRouter.post("/preview", validate({ body: previewBody }), async (req, res) => {
  const { items } = req.body as z.infer<typeof previewBody>;
  const cart = new Cart({
    user: new Types.ObjectId(),
    items: items.map(({ offerId, ...item }) => ({ offer: offerId, ...item })),
  });
  const body: z.infer<typeof cartResponse> = await cartView(cart, req.locale);
  res.json(body);
});

cartRouter.use(requireAuth);

cartRouter.get("/", async (req, res) => {
  const body: z.infer<typeof cartResponse> = await cartView(
    await findCart(req.user!._id),
    req.locale,
  );
  res.json(body);
});

cartRouter.post("/items", validate({ body: addBody }), async (req, res) => {
  const { offerId, quantity } = req.body as z.infer<typeof addBody>;
  const cart = await findCart(req.user!._id);
  await addItem(cart, offerId, quantity);
  await cart.save();
  res.json(await cartView(cart, req.locale));
});

cartRouter.patch(
  "/items/:offerId",
  validate({ params: itemParams, body: patchBody }),
  async (req, res) => {
    const { offerId } = req.params as z.infer<typeof itemParams>;
    const body = req.body as z.infer<typeof patchBody>;
    const cart = await findCart(req.user!._id);
    const item = cart.items.find((i) => String(i.offer) === offerId);
    if (!item) throw new HttpError(404, "not_found", "This item is not in the cart");
    if (body.savedForLater !== undefined) item.savedForLater = body.savedForLater;
    if (body.quantity !== undefined) await setQuantity(item, body.quantity);
    await cart.save();
    res.json(await cartView(cart, req.locale));
  },
);

cartRouter.delete("/items/:offerId", validate({ params: itemParams }), async (req, res) => {
  const { offerId } = req.params as z.infer<typeof itemParams>;
  const cart = await findCart(req.user!._id);
  cart.set(
    "items",
    cart.items.filter((i) => String(i.offer) !== offerId),
  );
  await cart.save();
  res.json(await cartView(cart, req.locale));
});

cartRouter.post("/merge", validate({ body: mergeBody }), async (req, res) => {
  const { items } = req.body as z.infer<typeof mergeBody>;
  const cart = await findCart(req.user!._id);
  for (const { offerId, quantity } of items) {
    try {
      await addItem(cart, offerId, quantity);
    } catch (err) {
      // An offer sold out or gone since the guest added it, or a full cart: skip it.
      if (!(err instanceof HttpError)) throw err;
    }
  }
  await cart.save();
  res.json(await cartView(cart, req.locale));
});

const cartOk = { description: "The cart", content: json(cartResponse) };
const signIn = errorResponse("Not signed in");

export const cartPaths: ZodOpenApiPathsObject = {
  "/api/cart": {
    get: {
      summary: "The cart, by store, with shipping per package and change flags",
      responses: { "200": cartOk, "401": signIn },
    },
  },
  "/api/cart/items": {
    post: {
      summary: "Add an offer; the quantity is capped by stock",
      requestBody: { content: json(addBody) },
      responses: {
        "200": cartOk,
        "400": errorResponse("Invalid input"),
        "401": signIn,
        "404": errorResponse("The offer is not for sale"),
        "409": errorResponse("Sold out (sold_out), or the cart is full (cart_full)"),
      },
    },
  },
  "/api/cart/items/{offerId}": {
    patch: {
      summary: "Change the quantity (capped by stock), or save for later and back",
      requestParams: { path: itemParams },
      requestBody: { content: json(patchBody) },
      responses: {
        "200": cartOk,
        "400": errorResponse("Invalid input"),
        "401": signIn,
        "404": errorResponse("Not in the cart, or the offer is not for sale"),
        "409": errorResponse("Sold out"),
      },
    },
    delete: {
      summary: "Remove a line",
      requestParams: { path: itemParams },
      responses: { "200": cartOk, "400": errorResponse("Invalid input"), "401": signIn },
    },
  },
  "/api/cart/preview": {
    post: {
      summary: "A guest's cart from the browser, shaped like the account cart; nothing is saved",
      requestBody: { content: json(previewBody) },
      responses: { "200": cartOk, "400": errorResponse("Invalid input") },
    },
  },
  "/api/cart/merge": {
    post: {
      summary: "Add a guest cart into the account cart on sign-in",
      description:
        "Quantities add up with lines already there, capped by stock; offers no longer for sale are skipped.",
      requestBody: { content: json(mergeBody) },
      responses: { "200": cartOk, "400": errorResponse("Invalid input"), "401": signIn },
    },
  },
};
