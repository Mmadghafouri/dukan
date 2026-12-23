import { randomBytes } from "node:crypto";
import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { listProducts, NO_FILTERS } from "../catalog/product-list.js";
import { Product } from "../catalog/product.model.js";
import { productCard } from "../catalog/products.routes.js";
import { shortName } from "../reviews/ratings.js";
import { User, type Locale } from "../users/user.model.js";
import { List, MAX_LIST_ITEMS, MAX_LISTS } from "./list.model.js";

const idParams = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/, "Not a list id") });
const itemParams = idParams.extend({ product: z.string().meta({ description: "Its slug" }) });
const tokenParams = z.object({ token: z.string().regex(/^[\w-]{20,40}$/, "Not a share link") });
const nameBody = z.object({ name: z.string().trim().min(1).max(40) });
const itemBody = z.object({ product: z.string().meta({ description: "Its slug" }) });

const summary = z
  .object({
    id: z.string(),
    name: z.string(),
    isDefault: z.boolean().meta({ description: "Favorites: cannot be renamed or deleted" }),
    count: z.int(),
    products: z
      .array(z.string())
      .meta({ description: "Slugs, newest first, for the picker's checkboxes and the hearts" }),
    shareToken: z.string().optional(),
  })
  .meta({ id: "ListSummary" });
const lists = z.object({ lists: z.array(summary).meta({ description: "Favorites first" }) });

const item = z
  .object({
    product: productCard,
    addedAt: z.iso.datetime(),
    priceChangeCents: z.int().optional().meta({
      description:
        "Best price now minus when added (negative: down); left out unless in stock both times",
    }),
    backInStock: z.boolean().meta({ description: "Out of stock when added, in stock now" }),
  })
  .meta({ id: "ListItem" });
const detail = z
  .object({
    id: z.string(),
    name: z.string(),
    isDefault: z.boolean(),
    shareToken: z.string().optional(),
    items: z
      .array(item)
      .meta({ description: "Newest first; products no longer live are left out" }),
  })
  .meta({ id: "List" });
const shared = z.object({
  name: z.string(),
  owner: z.string().meta({ description: "First name and last initial" }),
  items: z.array(item),
});

type ListDoc = InstanceType<typeof List>;

/** The user's lists, Favorites first (made here on first use), then oldest first. */
async function listsOf(user: Types.ObjectId) {
  await List.updateOne(
    { user, isDefault: true },
    { $setOnInsert: { name: "Favorites", items: [] } },
    { upsert: true },
  ).catch((err: { code?: number }) => {
    // Two first requests at once: the other one made it.
    if (err.code !== 11000) throw err;
  });
  return List.find({ user }).sort({ isDefault: -1, createdAt: 1, _id: 1 });
}

async function summaries(user: Types.ObjectId): Promise<z.infer<typeof lists>> {
  const docs = await listsOf(user);
  const products = await Product.find(
    { _id: { $in: docs.flatMap((l) => l.items.map((i) => i.product)) } },
    { slug: 1 },
  ).lean();
  const slugOf = new Map(products.map((p) => [String(p._id), p.slug]));
  return {
    lists: docs.map((l) => {
      const slugs = [...l.items].reverse().flatMap((i) => slugOf.get(String(i.product)) ?? []);
      return {
        id: String(l._id),
        name: l.name,
        isDefault: l.isDefault,
        count: slugs.length,
        products: slugs,
        shareToken: l.shareToken ?? undefined,
      };
    }),
  };
}

/** Each item's card now, with what changed since it was added. */
async function itemViews(list: ListDoc, locale: Locale) {
  const ids = [...list.items].reverse().map((i) => i.product);
  const { products } = await listProducts(NO_FILTERS, locale, ids, MAX_LIST_ITEMS);
  const bySlug = await Product.find({ _id: { $in: ids } }, { slug: 1 }).lean();
  const idOf = new Map(bySlug.map((p) => [p.slug, String(p._id)]));
  const added = new Map(list.items.map((i) => [String(i.product), i]));
  return products.map((card): z.infer<typeof item> => {
    const then = added.get(idOf.get(card.slug) ?? "")!;
    const inStock = !!card.offer?.inStock;
    return {
      product: card,
      addedAt: then.addedAt.toISOString(),
      priceChangeCents:
        inStock && then.addedPriceCents != null
          ? card.offer!.priceCents - then.addedPriceCents
          : undefined,
      backInStock: inStock && !then.addedInStock,
    };
  });
}

async function ownList(user: Types.ObjectId, id: string) {
  const list = await List.findOne({ _id: id, user });
  if (!list) throw new HttpError(404, "not_found", "No such list");
  return list;
}

function changeable(list: ListDoc) {
  if (list.isDefault) {
    throw new HttpError(409, "default_list", "Favorites cannot be renamed or deleted");
  }
}

export const listsRouter = Router();

// Before requireAuth: a share link opens without signing in.
listsRouter.get("/shared/:token", validate({ params: tokenParams }), async (req, res) => {
  const list = await List.findOne({ shareToken: req.params.token });
  if (!list) throw new HttpError(404, "not_found", "This link does not open a list");
  const owner = await User.findById(list.user, { name: 1 }).lean();
  const body: z.infer<typeof shared> = {
    name: list.name,
    owner: shortName(owner?.name ?? ""),
    items: await itemViews(list, req.locale),
  };
  res.json(body);
});

listsRouter.use(requireAuth);

listsRouter.get("/", async (req, res) => {
  res.json(await summaries(req.user!._id));
});

listsRouter.post("/", validate({ body: nameBody }), async (req, res) => {
  const user = req.user!._id;
  if ((await listsOf(user)).length >= MAX_LISTS) {
    throw new HttpError(409, "too_many", `You can keep up to ${MAX_LISTS} lists`);
  }
  await List.create({ user, name: (req.body as z.infer<typeof nameBody>).name });
  res.status(201).json(await summaries(user));
});

listsRouter.get("/:id", validate({ params: idParams }), async (req, res) => {
  const list = await ownList(req.user!._id, req.params.id as string);
  const body: z.infer<typeof detail> = {
    id: String(list._id),
    name: list.name,
    isDefault: list.isDefault,
    shareToken: list.shareToken ?? undefined,
    items: await itemViews(list, req.locale),
  };
  res.json(body);
});

listsRouter.patch("/:id", validate({ params: idParams, body: nameBody }), async (req, res) => {
  const list = await ownList(req.user!._id, req.params.id as string);
  changeable(list);
  list.name = (req.body as z.infer<typeof nameBody>).name;
  await list.save();
  res.json(await summaries(req.user!._id));
});

listsRouter.delete("/:id", validate({ params: idParams }), async (req, res) => {
  const list = await ownList(req.user!._id, req.params.id as string);
  changeable(list);
  await list.deleteOne();
  res.json(await summaries(req.user!._id));
});

listsRouter.post("/:id/items", validate({ params: idParams, body: itemBody }), async (req, res) => {
  const list = await ownList(req.user!._id, req.params.id as string);
  const slug = (req.body as z.infer<typeof itemBody>).product;
  const product = await Product.findOne({ slug, status: "live" }, { _id: 1 }).lean();
  if (!product) throw new HttpError(404, "not_found", "No such product");
  if (!list.items.some((i) => i.product.equals(product._id))) {
    if (list.items.length >= MAX_LIST_ITEMS) {
      throw new HttpError(409, "too_many", `A list holds up to ${MAX_LIST_ITEMS} products`);
    }
    const [card] = (await listProducts(NO_FILTERS, req.locale, [product._id])).products;
    const inStock = !!card?.offer?.inStock;
    list.items.push({
      product: product._id,
      addedPriceCents: inStock ? card!.offer!.priceCents : undefined,
      addedInStock: inStock,
      addedAt: new Date(),
    });
    await list.save();
  }
  res.json(await summaries(req.user!._id));
});

listsRouter.delete("/:id/items/:product", validate({ params: itemParams }), async (req, res) => {
  const { id, product: slug } = req.params as z.infer<typeof itemParams>;
  const list = await ownList(req.user!._id, id);
  const product = await Product.findOne({ slug }, { _id: 1 }).lean();
  if (product) {
    list.items.pull({ product: product._id });
    await list.save();
  }
  res.json(await summaries(req.user!._id));
});

listsRouter.post("/:id/share", validate({ params: idParams }), async (req, res) => {
  const list = await ownList(req.user!._id, req.params.id as string);
  list.shareToken ??= randomBytes(16).toString("base64url");
  await list.save();
  res.json({ shareToken: list.shareToken });
});

const listsOk = { description: "The user's lists", content: json(lists) };
const signIn = errorResponse("Not signed in");
const invalid = errorResponse("Invalid input");
const noList = errorResponse("No such list");

export const listsPaths: ZodOpenApiPathsObject = {
  "/api/lists": {
    get: {
      summary: "The user's favorite lists; Favorites is made on first use",
      responses: { "200": listsOk, "401": signIn },
    },
    post: {
      summary: "Make a named list",
      requestBody: { content: json(nameBody) },
      responses: {
        "201": listsOk,
        "400": invalid,
        "401": signIn,
        "409": errorResponse(`Already ${MAX_LISTS} lists`),
      },
    },
  },
  "/api/lists/{id}": {
    get: {
      summary: "A list with each product's card and its price and stock change since added",
      requestParams: { path: idParams },
      responses: {
        "200": { description: "The list", content: json(detail) },
        "400": invalid,
        "401": signIn,
        "404": noList,
      },
    },
    patch: {
      summary: "Rename a list",
      requestParams: { path: idParams },
      requestBody: { content: json(nameBody) },
      responses: {
        "200": listsOk,
        "400": invalid,
        "401": signIn,
        "404": noList,
        "409": errorResponse("Favorites keeps its name"),
      },
    },
    delete: {
      summary: "Delete a list; the products stay in the store",
      requestParams: { path: idParams },
      responses: {
        "200": listsOk,
        "400": invalid,
        "401": signIn,
        "404": noList,
        "409": errorResponse("Favorites cannot be deleted"),
      },
    },
  },
  "/api/lists/{id}/items": {
    post: {
      summary: "Save a product to a list; saving it again changes nothing",
      requestParams: { path: idParams },
      requestBody: { content: json(itemBody) },
      responses: {
        "200": listsOk,
        "400": invalid,
        "401": signIn,
        "404": errorResponse("No such list or live product"),
        "409": errorResponse(`The list already holds ${MAX_LIST_ITEMS} products`),
      },
    },
  },
  "/api/lists/{id}/items/{product}": {
    delete: {
      summary: "Take a product out of a list",
      requestParams: { path: itemParams },
      responses: { "200": listsOk, "400": invalid, "401": signIn, "404": noList },
    },
  },
  "/api/lists/{id}/share": {
    post: {
      summary: "The list's private share link token, made on first use",
      description:
        "The client opens a shared list at a page that calls GET /api/lists/shared/{token}.",
      requestParams: { path: idParams },
      responses: {
        "200": {
          description: "The token",
          content: json(z.object({ shareToken: z.string() })),
        },
        "400": invalid,
        "401": signIn,
        "404": noList,
      },
    },
  },
  "/api/lists/shared/{token}": {
    get: {
      summary: "A list opened from its share link, read-only; no sign-in needed",
      requestParams: { path: tokenParams },
      responses: {
        "200": { description: "The list", content: json(shared) },
        "400": errorResponse("Not a share link"),
        "404": errorResponse("This link does not open a list"),
      },
    },
  },
};
