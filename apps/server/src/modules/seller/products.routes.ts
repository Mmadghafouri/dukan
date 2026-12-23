import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { startProcessing } from "../../jobs/advance.js";
import { errorResponse } from "../../lib/openapi.js";
import { slugify } from "../../lib/slug.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { ProductType, visibleFields } from "../catalog/product-type.model.js";
import { Product, PRODUCT_STATUSES } from "../catalog/product.model.js";
import { Variant } from "../catalog/variant.model.js";
import { blobPhoto, checkOwnPhotos } from "../uploads/uploads.routes.js";
import type { Locale } from "../users/user.model.js";
import { requireStore, storeErrors } from "./seller.js";

const MAX_VERSIONS = 50;

const submitBody = z.object({
  category: z.string().min(1).meta({ description: "Category slug" }),
  brand: z.string().min(1).meta({ description: "Brand slug" }),
  title: z.string().trim().min(3, "3 to 120 characters").max(120, "3 to 120 characters"),
  description: z.string().trim().max(3000).optional(),
  photos: z.array(blobPhoto).min(1, "Add at least one photo").max(8, "Up to 8 photos"),
  values: z
    .record(z.string(), z.union([z.string().trim().min(1).max(200), z.number()]))
    .default({})
    .meta({
      description:
        "The type's other fields by key: a number, a choice key, or text (translated fields are translated on save)",
    }),
  versions: z.record(z.string(), z.array(z.string()).min(1)).default({}).meta({
    description:
      "Choice keys for each variant field (colour, storage); every combination becomes a version",
  }),
  barcode: z
    .string()
    .trim()
    .regex(/^\d{8,14}$/, "8 to 14 digits")
    .optional()
    .meta({ description: "Only for a product with one version" }),
});
type Submit = z.infer<typeof submitBody>;

const sellerProduct = z
  .object({
    slug: z.string(),
    title: z.string(),
    category: z.string().meta({ description: "Its category's name" }),
    image: z.string().optional(),
    status: z.enum(PRODUCT_STATUSES),
    rejectReason: z.string().optional(),
    mergedInto: z.string().optional().meta({ description: "The slug it was merged into" }),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "SellerProduct" });

const fieldError = (fields: Record<string, string>) =>
  new HttpError(400, "invalid_input", "Some fields are not valid", fields);

/** Every combination of the picked values: { colour: [a, b], storage: [c] } → [{a, c}, {b, c}]. */
export function combinations(versions: Record<string, string[]>) {
  return Object.entries(versions).reduce<Record<string, string>[]>(
    (all, [key, values]) => all.flatMap((axes) => values.map((v) => ({ ...axes, [key]: v }))),
    [{}],
  );
}

/** The submitted values checked against the category's product type, in the shape products keep. */
function readFields(
  type: { fields: Parameters<typeof visibleFields>[0]["fields"] },
  input: Submit,
  locale: Locale,
) {
  const errors: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const versions: Record<string, string[]> = {};
  for (const field of visibleFields(type)) {
    const keys = field.choices?.map((c) => c.key);
    if (field.axis) {
      const picked = [...new Set(input.versions[field.key] ?? [])];
      if (!picked.length) errors[`versions.${field.key}`] = "Pick at least one";
      else if (keys && picked.some((v) => !keys.includes(v))) {
        errors[`versions.${field.key}`] = "Pick from the list";
      } else versions[field.key] = picked;
      continue;
    }
    const value = input.values[field.key];
    if (value === undefined) {
      if (field.required) errors[`values.${field.key}`] = "Required";
      continue;
    }
    if (field.kind === "number") {
      if (typeof value !== "number") errors[`values.${field.key}`] = "Enter a number";
      else values[field.key] = value;
    } else if (field.kind === "choice") {
      if (!keys?.includes(String(value))) errors[`values.${field.key}`] = "Pick from the list";
      else values[field.key] = String(value);
    } else {
      values[field.key] = field.translated
        ? { [locale]: String(value), source: locale, edited: [] }
        : String(value);
    }
  }
  if (Object.keys(errors).length) throw fieldError(errors);
  return { values, versions };
}

const words = (text: string) => new Set(slugify(text).split("-").filter(Boolean));

/** Live products of the brand whose title shares most of its words with this one. */
async function likelyDuplicates(brand: Types.ObjectId, title: string) {
  const mine = words(title);
  const live = await Product.find({ brand, status: "live" }, { title: 1 }).lean();
  return live
    .filter((p) =>
      Object.values(p.title).some((t) => {
        if (typeof t !== "string") return false;
        const theirs = words(t);
        const shared = [...mine].filter((w) => theirs.has(w)).length;
        return shared / Math.max(mine.size, theirs.size) >= 0.5;
      }),
    )
    .map((p) => p._id);
}

async function freeSlug(title: string) {
  const base = slugify(title) || "product";
  let slug = base;
  for (let n = 2; await Product.exists({ slug }); n++) slug = `${base}-${n}`;
  return slug;
}

export const sellerProductsRouter = Router();

sellerProductsRouter.get("/", ...requireStore, async (req, res) => {
  const products = await Product.find({ createdBy: req.user!._id }).sort({ createdAt: -1 }).lean();
  const [categories, merged] = await Promise.all([
    Category.find({ _id: { $in: products.map((p) => p.category) } }, { name: 1 }).lean(),
    Product.find({ _id: { $in: products.flatMap((p) => p.mergedInto ?? []) } }, { slug: 1 }).lean(),
  ]);
  const body: z.infer<typeof sellerProduct>[] = products.map((p) => ({
    slug: p.slug,
    title: inLocale(p.title, req.locale),
    category: inLocale(categories.find((c) => c._id.equals(p.category))?.name ?? {}, req.locale),
    image: p.images[0],
    status: p.status,
    rejectReason: p.rejectReason ?? undefined,
    mergedInto: merged.find((m) => p.mergedInto?.equals(m._id))?.slug,
    createdAt: p.createdAt.toISOString(),
  }));
  res.json({ products: body });
});

sellerProductsRouter.post(
  "/",
  ...requireStore,
  validate({ body: submitBody }),
  async (req, res) => {
    const input = req.body as Submit;
    checkOwnPhotos(req.user!.id, input.photos);
    const [category, brand] = await Promise.all([
      Category.findOne({ slug: input.category }).lean(),
      Brand.findOne({ slug: input.brand }).lean(),
    ]);
    if (!category) throw fieldError({ category: "Pick a category" });
    if (!brand) throw fieldError({ brand: "Pick a brand" });
    const type = await ProductType.findById(category.productType).orFail().lean();
    const { values, versions } = readFields(type, input, req.locale);
    const all = combinations(versions);
    if (all.length > MAX_VERSIONS) throw fieldError({ versions: `Up to ${MAX_VERSIONS} versions` });
    if (input.barcode && all.length > 1) {
      throw fieldError({ barcode: "A barcode belongs to one version: submit it without one" });
    }

    const text = (t: string) => ({ [req.locale]: t, source: req.locale, edited: [] });
    const product = new Product({
      slug: await freeSlug(input.title),
      title: text(input.title),
      description: input.description ? text(input.description) : undefined,
      images: input.photos,
      brand: brand._id,
      category: category._id,
      values,
      status: "pending",
      createdBy: req.user!._id,
      duplicates: await likelyDuplicates(brand._id, input.title),
    });
    await product.save();
    await Variant.insertMany(
      all.map((axes) => ({
        product: product._id,
        axes,
        image: input.photos[0],
        sku: [product.slug, ...Object.values(axes)].join("-").toUpperCase(),
        barcode: input.barcode,
      })),
    );
    // Auto-processing makes it live (PRD: auto-approval skips the duplicate check)
    await startProcessing("product", String(product._id), "pending");
    res.status(201).json({
      slug: product.slug,
      status: product.status,
      versions: all.length,
      duplicates: (product.duplicates ?? []).length,
    });
  },
);

export const sellerProductsPaths: ZodOpenApiPathsObject = {
  "/api/seller/products": {
    get: {
      summary: "The products this seller submitted, newest first, with their review status",
      responses: {
        "200": {
          description: "Their products",
          content: json(z.object({ products: z.array(sellerProduct) })),
        },
        ...storeErrors,
      },
    },
    post: {
      summary:
        "Submits a new product as pending, with its versions and likely duplicates; auto-processing makes it live",
      requestBody: { content: json(submitBody) },
      responses: {
        "201": {
          description: "Submitted",
          content: json(
            z.object({
              slug: z.string(),
              status: z.enum(PRODUCT_STATUSES),
              versions: z.int(),
              duplicates: z.int().meta({ description: "How many live products look the same" }),
            }),
          ),
        },
        "400": errorResponse("A field is missing or not valid for the category's type"),
        ...storeErrors,
      },
    },
  },
};
