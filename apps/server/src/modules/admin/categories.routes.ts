import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { slugify } from "../../lib/slug.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { ProductType } from "../catalog/product-type.model.js";
import { Product } from "../catalog/product.model.js";
import { adminErrors, escapeRegex, idParams, requireAdmin } from "./admin.js";

const objectId = z.string().regex(/^[0-9a-f]{24}$/, "Not an id");
const name = z.string().trim().min(2, "2 to 40 characters").max(40, "2 to 40 characters");
const names = z
  .object({ en: name, fa: name, ar: name, ckb: name })
  .meta({ description: "Written by the admin in all four languages; none is machine translated" });

export const categoryBody = z.object({
  name: names,
  parent: objectId.nullable().default(null).meta({ description: "None for a top-level one" }),
  productType: objectId,
  icon: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/, "A lucide icon name")
    .optional()
    .meta({ description: "For the categories menu, e.g. smartphone" }),
});
const categoryEdit = categoryBody.partial().meta({
  description: "A new parent moves it; its type can change only while it holds no products",
});
const adminCategory = z.object({
  id: z.string(),
  slug: z.string(),
  name: names,
  parent: z.string().optional(),
  productType: z.object({ id: z.string(), name: z.string() }),
  icon: z.string().optional(),
  products: z.int().meta({ description: "Products in it, whatever their status" }),
});

const brandBody = z.object({
  name: z.string().trim().min(1, "1 to 40 characters").max(40, "1 to 40 characters"),
  categories: z.array(objectId).max(20).default([]),
  hidden: z.boolean().default(false).meta({ description: "Off: left out of the brand lists" }),
});
const brandEdit = brandBody.partial();
const adminBrand = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  logo: z.string().optional(),
  categories: z.array(z.object({ id: z.string(), name: z.string() })),
  products: z.int(),
  hidden: z.boolean(),
});

const fieldError = (fields: Record<string, string>) =>
  new HttpError(400, "invalid_input", "Some fields are not valid", fields);

async function freeSlug(text: string, taken: (slug: string) => Promise<unknown>) {
  const base = slugify(text) || "item";
  let slug = base;
  for (let n = 2; await taken(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/** Refuses a parent that does not exist, or that is the category itself or below it. */
async function checkParent(parent: string | null | undefined, self?: Types.ObjectId) {
  if (!parent) return;
  if (!(await Category.exists({ _id: parent }))) throw fieldError({ parent: "Pick a category" });
  // Walks up from the new parent: meeting the category itself would make a loop.
  for (let id: Types.ObjectId | undefined = new Types.ObjectId(parent); id;) {
    if (self?.equals(id)) throw fieldError({ parent: "A category cannot go under itself" });
    id = (await Category.findById(id, { parent: 1 }).lean())?.parent ?? undefined;
  }
}

async function checkType(id: string | undefined) {
  if (id && !(await ProductType.exists({ _id: id }))) {
    throw fieldError({ productType: "Pick a product type" });
  }
}

async function checkCategories(ids: string[] | undefined) {
  if (ids && (await Category.countDocuments({ _id: { $in: ids } })) !== new Set(ids).size) {
    throw fieldError({ categories: "Pick categories from the list" });
  }
}

export const adminCategoriesRouter = Router();
adminCategoriesRouter.use(...requireAdmin);

adminCategoriesRouter.get("/categories", async (_req, res) => {
  const [categories, counts, types] = await Promise.all([
    Category.find().sort({ _id: 1 }).lean(),
    Product.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $group: { _id: "$category", n: { $sum: 1 } } },
    ]),
    ProductType.find({}, { name: 1 }).lean(),
  ]);
  const body: z.infer<typeof adminCategory>[] = categories.map((c) => ({
    id: String(c._id),
    slug: c.slug,
    name: {
      en: inLocale(c.name, "en"),
      fa: inLocale(c.name, "fa"),
      ar: inLocale(c.name, "ar"),
      ckb: inLocale(c.name, "ckb"),
    },
    parent: c.parent ? String(c.parent) : undefined,
    productType: {
      id: String(c.productType),
      name: types.find((t) => t._id.equals(c.productType))?.name ?? "",
    },
    icon: c.icon ?? undefined,
    products: counts.find((n) => n._id.equals(c._id))?.n ?? 0,
  }));
  res.json({ categories: body });
});

/** Checks and makes a category; also how an admin adds a seller's requested one. */
export async function createCategory(input: z.infer<typeof categoryBody>) {
  await Promise.all([checkParent(input.parent), checkType(input.productType)]);
  return Category.create({
    ...input,
    name: { ...input.name, source: "en", edited: [] },
    parent: input.parent ?? undefined,
    slug: await freeSlug(input.name.en, (slug) => Category.exists({ slug }).exec()),
  });
}

adminCategoriesRouter.post("/categories", validate({ body: categoryBody }), async (req, res) => {
  const category = await createCategory(req.body as z.infer<typeof categoryBody>);
  res.status(201).json({ id: String(category._id), slug: category.slug });
});

adminCategoriesRouter.patch(
  "/categories/:id",
  validate({ params: idParams, body: categoryEdit }),
  async (req, res) => {
    const input = req.body as z.infer<typeof categoryEdit>;
    const category = await Category.findById(req.params.id);
    if (!category) throw new HttpError(404, "not_found", "No such category");
    await Promise.all([checkParent(input.parent, category._id), checkType(input.productType)]);
    if (input.productType && !category.productType.equals(input.productType)) {
      // Its products' values follow the type's fields.
      if (await Product.exists({ category: category._id })) {
        throw new HttpError(409, "has_products", "Move its products out before changing its type");
      }
      category.set("productType", input.productType);
    }
    if (input.name) category.set("name", { ...input.name, source: "en", edited: [] });
    if (input.parent !== undefined) category.set("parent", input.parent ?? undefined);
    if (input.icon !== undefined) category.icon = input.icon;
    await category.save();
    res.json({ id: String(category._id), slug: category.slug });
  },
);

adminCategoriesRouter.delete(
  "/categories/:id",
  validate({ params: idParams }),
  async (req, res) => {
    const id = req.params.id as string;
    if (!(await Category.exists({ _id: id }))) {
      throw new HttpError(404, "not_found", "No such category");
    }
    if (await Category.exists({ parent: id })) {
      throw new HttpError(409, "has_children", "Move or remove the categories under it first");
    }
    if (await Product.exists({ category: id })) {
      throw new HttpError(409, "has_products", "Move its products to another category first");
    }
    await Promise.all([
      Category.deleteOne({ _id: id }),
      Brand.updateMany({ categories: id }, { $pull: { categories: id } }),
    ]);
    res.status(204).end();
  },
);

adminCategoriesRouter.get("/brands", async (req, res) => {
  const [brands, counts] = await Promise.all([
    Brand.find()
      .sort({ name: 1 })
      .populate<{ categories: { _id: Types.ObjectId; name: Record<string, string> }[] }>(
        "categories",
        "name",
      )
      .lean(),
    Product.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $group: { _id: "$brand", n: { $sum: 1 } } },
    ]),
  ]);
  const body: z.infer<typeof adminBrand>[] = brands.map((b) => ({
    id: String(b._id),
    slug: b.slug,
    name: b.name,
    logo: b.logo ?? undefined,
    categories: b.categories.map((c) => ({
      id: String(c._id),
      name: inLocale(c.name, req.locale),
    })),
    products: counts.find((n) => n._id.equals(b._id))?.n ?? 0,
    hidden: b.hidden,
  }));
  res.json({ brands: body });
});

const nameTaken = () => new HttpError(409, "duplicate_name", "A brand already has this name");
const sameName = (n: string) => ({ name: new RegExp(`^${escapeRegex(n)}$`, "i") });

adminCategoriesRouter.post("/brands", validate({ body: brandBody }), async (req, res) => {
  const input = req.body as z.infer<typeof brandBody>;
  await checkCategories(input.categories);
  if (await Brand.exists(sameName(input.name))) throw nameTaken();
  const brand = await Brand.create({
    ...input,
    slug: await freeSlug(input.name, (slug) => Brand.exists({ slug }).exec()),
  });
  res.status(201).json({ id: String(brand._id), slug: brand.slug });
});

adminCategoriesRouter.patch(
  "/brands/:id",
  validate({ params: idParams, body: brandEdit }),
  async (req, res) => {
    const input = req.body as z.infer<typeof brandEdit>;
    await checkCategories(input.categories);
    if (
      input.name &&
      (await Brand.exists({ ...sameName(input.name), _id: { $ne: req.params.id } }))
    ) {
      throw nameTaken();
    }
    // The slug stays: links to /b/<slug> keep working after a rename.
    const brand = await Brand.findByIdAndUpdate(req.params.id, input, { returnDocument: "after" });
    if (!brand) throw new HttpError(404, "not_found", "No such brand");
    res.json({ id: String(brand._id), slug: brand.slug });
  },
);

const created = z.object({ id: z.string(), slug: z.string() });
const notFound = errorResponse("No such category or brand");

export const adminCategoriesPaths: ZodOpenApiPathsObject = {
  "/api/admin/categories": {
    get: {
      summary: "Every category, oldest first, with its four names, parent, type and product count",
      responses: {
        "200": {
          description: "The categories",
          content: json(z.object({ categories: z.array(adminCategory) })),
        },
        ...adminErrors,
      },
    },
    post: {
      summary: "Add a category with names in all four languages",
      requestBody: { content: json(categoryBody) },
      responses: {
        "201": { description: "Added", content: json(created) },
        "400": errorResponse("Invalid input, an unknown parent or type"),
        ...adminErrors,
      },
    },
  },
  "/api/admin/categories/{id}": {
    patch: {
      summary: "Rename, move, retype or re-icon a category",
      requestParams: { path: idParams },
      requestBody: { content: json(categoryEdit) },
      responses: {
        "200": { description: "Saved", content: json(created) },
        "400": errorResponse("Invalid input, or a parent under itself"),
        ...adminErrors,
        "404": notFound,
        "409": errorResponse("A new type while it holds products (has_products)"),
      },
    },
    delete: {
      summary: "Remove an empty category",
      requestParams: { path: idParams },
      responses: {
        "204": { description: "Removed" },
        ...adminErrors,
        "404": notFound,
        "409": errorResponse("It holds products (has_products) or categories (has_children)"),
      },
    },
  },
  "/api/admin/brands": {
    get: {
      summary: "Every brand, A to Z, with its categories, product count and switch",
      responses: {
        "200": {
          description: "The brands",
          content: json(z.object({ brands: z.array(adminBrand) })),
        },
        ...adminErrors,
      },
    },
    post: {
      summary: "Add a brand",
      requestBody: { content: json(brandBody) },
      responses: {
        "201": { description: "Added", content: json(created) },
        "400": errorResponse("Invalid input"),
        ...adminErrors,
        "409": errorResponse("The name is taken (duplicate_name)"),
      },
    },
  },
  "/api/admin/brands/{id}": {
    patch: {
      summary: "Rename a brand, change its categories, or switch it on or off",
      requestParams: { path: idParams },
      requestBody: { content: json(brandEdit) },
      responses: {
        "200": { description: "Saved", content: json(created) },
        "400": errorResponse("Invalid input"),
        ...adminErrors,
        "404": notFound,
        "409": errorResponse("The name is taken (duplicate_name)"),
      },
    },
  },
};
