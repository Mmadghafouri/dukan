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
// A seller never sees Hidden: see the list below.
const sellerStatus = z.enum(PRODUCT_STATUSES).exclude(["hidden"]);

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
    status: sellerStatus,
    rejectReason: z.string().optional(),
    mergedInto: z
      .object({ slug: z.string(), title: z.string() })
      .optional()
      .meta({ description: "The product it was merged into" }),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "SellerProduct" });

const fieldsQuery = z.object({
  category: z.string().min(1).meta({ description: "Category slug" }),
});
const typeField = z.object({
  key: z.string(),
  label: z.string(),
  kind: z.enum(["text", "number", "choice"]),
  unit: z.string().optional(),
  choices: z.array(z.object({ key: z.string(), label: z.string() })).optional(),
  required: z.boolean(),
  axis: z.boolean().meta({ description: "A variant field: pick one or more values" }),
});
const fieldsResponse = z.object({ fields: z.array(typeField) });

const duplicatesQuery = z.object({
  brand: z.string().min(1).meta({ description: "Brand slug" }),
  title: z.string().trim().min(3).max(120),
});
const duplicatesResponse = z.object({
  products: z.array(
    z.object({ slug: z.string(), title: z.string(), image: z.string().optional() }),
  ),
});

const slugParams = z.object({ slug: z.string().min(1) });
const resubmitBody = z.object({
  photos: z.array(blobPhoto).min(1, "Add at least one photo").max(8, "Up to 8 photos"),
});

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

/** Live products of the brand whose title shares most of its words with this one, closest first. */
async function likelyDuplicates(brand: Types.ObjectId, title: string) {
  const mine = words(title);
  const live = await Product.find({ brand, status: "live" }, { title: 1 }).lean();
  const score = (t: unknown) => {
    if (typeof t !== "string") return 0;
    const theirs = words(t);
    const shared = [...mine].filter((w) => theirs.has(w)).length;
    return shared / Math.max(mine.size, theirs.size);
  };
  return live
    .map((p) => ({ id: p._id, score: Math.max(...Object.values(p.title).map(score)) }))
    .filter((p) => p.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .map((p) => p.id);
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
    Product.find(
      { _id: { $in: products.flatMap((p) => p.mergedInto ?? []) } },
      { slug: 1, title: 1 },
    ).lean(),
  ]);
  const body: z.infer<typeof sellerProduct>[] = products.map((p) => ({
    slug: p.slug,
    title: inLocale(p.title, req.locale),
    category: inLocale(categories.find((c) => c._id.equals(p.category))?.name ?? {}, req.locale),
    image: p.images[0],
    // shortcut: a product an admin hid shows as live to its seller; give it its own label when
    // the seller page needs one.
    status: p.status === "hidden" ? "live" : p.status,
    rejectReason: p.rejectReason ?? undefined,
    mergedInto: merged
      .filter((m) => p.mergedInto?.equals(m._id))
      .map((m) => ({ slug: m.slug, title: inLocale(m.title, req.locale) }))[0],
    createdAt: p.createdAt.toISOString(),
  }));
  res.json({ products: body });
});

sellerProductsRouter.get(
  "/fields",
  ...requireStore,
  validate({ query: fieldsQuery }),
  async (req, res) => {
    const { category: slug } = req.query as z.infer<typeof fieldsQuery>;
    const category = await Category.findOne({ slug }, { productType: 1 }).lean();
    if (!category) throw new HttpError(404, "not_found", "No such category");
    const type = await ProductType.findById(category.productType).lean();
    const label = (t: Parameters<typeof inLocale>[0]) => inLocale(t, req.locale);
    const body: z.infer<typeof fieldsResponse> = {
      fields: (type ? visibleFields(type) : []).map((f) => ({
        key: f.key,
        label: label(f.label),
        kind: f.kind,
        unit: f.unit ?? undefined,
        choices: f.choices?.map((c) => ({ key: c.key, label: label(c.label) })),
        required: f.required,
        axis: f.axis,
      })),
    };
    res.json(body);
  },
);

sellerProductsRouter.get(
  "/duplicates",
  ...requireStore,
  validate({ query: duplicatesQuery }),
  async (req, res) => {
    const { brand: slug, title } = req.query as z.infer<typeof duplicatesQuery>;
    const brand = await Brand.findOne({ slug }, { _id: 1 }).lean();
    const ids = brand ? (await likelyDuplicates(brand._id, title)).slice(0, 3) : [];
    const found = await Product.find(
      { _id: { $in: ids } },
      { slug: 1, title: 1, images: 1 },
    ).lean();
    const body: z.infer<typeof duplicatesResponse> = {
      // In the order of likeness
      products: ids
        .map((id) => found.find((p) => p._id.equals(id))!)
        .map((p) => ({
          slug: p.slug,
          title: inLocale(p.title, req.locale),
          image: p.images[0],
        })),
    };
    res.json(body);
  },
);

sellerProductsRouter.post(
  "/:slug/resubmit",
  ...requireStore,
  validate({ params: slugParams, body: resubmitBody }),
  async (req, res) => {
    const { photos } = req.body as z.infer<typeof resubmitBody>;
    checkOwnPhotos(req.user!.id, photos);
    const product = await Product.findOneAndUpdate(
      { slug: req.params.slug, createdBy: req.user!._id, status: "rejected" },
      { images: photos, status: "pending", $unset: { rejectReason: 1 } },
      { returnDocument: "after" },
    );
    if (!product)
      throw new HttpError(404, "not_found", "No rejected product of yours has this slug");
    await Variant.updateMany({ product: product._id }, { image: photos[0] });
    await startProcessing("product", String(product._id), "pending");
    res.json({ slug: product.slug, status: product.status });
  },
);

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
              status: sellerStatus,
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
  "/api/seller/products/fields": {
    get: {
      summary: "The fields of a category's product type, for the Submit a product form",
      requestParams: { query: fieldsQuery },
      responses: {
        "200": {
          description: "The fields, in the reader's language",
          content: json(fieldsResponse),
        },
        ...storeErrors,
      },
    },
  },
  "/api/seller/products/duplicates": {
    get: {
      summary: "Live products of the brand whose title looks the same, while the seller types",
      requestParams: { query: duplicatesQuery },
      responses: {
        "200": { description: "Up to three products", content: json(duplicatesResponse) },
        ...storeErrors,
      },
    },
  },
  "/api/seller/products/{slug}/resubmit": {
    post: {
      summary:
        "Sends a rejected product back for review with new photos; auto-processing makes it live",
      requestParams: { path: slugParams },
      requestBody: { content: json(resubmitBody) },
      responses: {
        "200": {
          description: "Pending again",
          content: json(z.object({ slug: z.string(), status: sellerStatus })),
        },
        "400": errorResponse("No photos, or photos that are not the seller's uploads"),
        ...storeErrors,
      },
    },
  },
};
