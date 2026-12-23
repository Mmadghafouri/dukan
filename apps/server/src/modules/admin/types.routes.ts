import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { slugify } from "../../lib/slug.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Category } from "../catalog/category.model.js";
import { FIELD_KINDS, ProductType, type ProductTypeDoc } from "../catalog/product-type.model.js";
import { Product } from "../catalog/product.model.js";
import type { Locale } from "../users/user.model.js";
import { adminErrors, escapeRegex, idParams, nextText, requireAdmin, type Text } from "./admin.js";

const label = z.string().trim().min(1, "Enter a name").max(40, "Up to 40 characters");
const fieldInput = z.object({
  key: z.string().optional().meta({ description: "An existing field's key; none for a new one" }),
  label,
  kind: z.enum(FIELD_KINDS).meta({ description: "Cannot change on an existing field" }),
  unit: z.string().trim().max(12).optional().meta({ description: "Number fields: mAh, in, g" }),
  choices: z
    .array(z.object({ key: z.string().optional(), label }))
    .max(50)
    .optional()
    .meta({ description: "Choice fields: at least 2; keep an existing choice's key" }),
  required: z.boolean().default(false),
  filter: z.boolean().default(false),
  translated: z.boolean().default(false).meta({ description: "Text fields only" }),
  axis: z.boolean().default(false).meta({ description: "Choice fields: buyers pick a version" }),
});
const typeBody = z
  .object({
    name: z.string().trim().min(1, "Enter a name").max(40, "Up to 40 characters"),
    fields: z.array(fieldInput).max(40),
  })
  .meta({
    description:
      "Labels are in the admin's language. `fields` is the whole visible list, in order: an existing field left out is removed, which hides it on products; nothing is deleted",
  });
const typeEdit = typeBody.partial();

const adminType = z.object({
  id: z.string(),
  name: z.string(),
  fields: z.array(
    fieldInput.required({ key: true }).extend({ removed: z.boolean() }).meta({
      description: "Removed fields last; products that have them keep their values",
    }),
  ),
  categories: z.array(z.string()).meta({ description: "Names of the categories using it" }),
  products: z.int(),
});

type Field = ProductTypeDoc["fields"][number];
type Input = z.infer<typeof fieldInput>;

const invalid = (fields: Record<string, string>) =>
  new HttpError(400, "invalid_input", "Some fields are not valid", fields);

/** A key from the label, unique in the type: "Screen size" → screen_size, else field_3. */
function newKey(text: string, taken: Set<string>, n: number) {
  const base = slugify(text).replace(/-/g, "_") || `field_${n}`;
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}_${i}`;
  taken.add(key);
  return key;
}

/**
 * The type's new field list from the admin's: checks the rules, keeps keys, kinds and hand fixes,
 * and marks the existing fields left out as removed.
 */
function buildFields(old: Field[], input: Input[], locale: Locale) {
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  const taken = new Set(old.map((f) => f.key));
  const plain = (t: unknown) => (t as { toObject?: () => Text }).toObject?.() ?? (t as Text);

  const fields = input.map((f, i) => {
    const before = f.key === undefined ? undefined : old.find((o) => o.key === f.key);
    const name = f.label.toLowerCase();
    if (seen.has(name)) errors[`fields.${i}.label`] = "Two fields have this name";
    seen.add(name);
    if (f.key !== undefined && !before) errors[`fields.${i}.key`] = "No such field";
    if (before && before.kind !== f.kind)
      errors[`fields.${i}.kind`] = "A field's kind cannot change";
    const choices = f.kind === "choice" ? (f.choices ?? []) : undefined;
    if (choices && new Set(choices.map((c) => c.label.toLowerCase())).size < 2) {
      errors[`fields.${i}.choices`] = "Add at least 2 different choices";
    }
    const choiceKeys = new Set(before?.choices?.map((c) => c.key));
    return {
      key: before?.key ?? newKey(f.label, taken, i + 1),
      label: nextText(before && plain(before.label), locale, f.label),
      kind: f.kind,
      unit: f.kind === "number" ? f.unit || undefined : undefined,
      choices: choices?.map((c, j) => {
        const was = before?.choices?.find((o) => o.key === c.key);
        if (c.key !== undefined && !was) errors[`fields.${i}.choices.${j}.key`] = "No such choice";
        return {
          key: was?.key ?? newKey(c.label, choiceKeys, j + 1),
          label: nextText(was && plain(was.label), locale, c.label),
        };
      }),
      required: f.required,
      filter: f.filter,
      translated: f.kind === "text" && f.translated,
      axis: f.kind === "choice" && f.axis,
      removed: false,
    };
  });
  if (Object.keys(errors).length) throw invalid(errors);
  const kept = new Set(fields.map((f) => f.key));
  const removed = old
    .filter((f) => !kept.has(f.key))
    .map((f) => ({ ...(f as unknown as { toObject(): object }).toObject(), removed: true }));
  return [...fields, ...removed];
}

async function checkName(name: string, own?: Types.ObjectId) {
  const taken = await ProductType.exists({
    name: new RegExp(`^${escapeRegex(name)}$`, "i"),
    _id: { $ne: own },
  });
  if (taken) throw new HttpError(409, "duplicate_name", "A product type already has this name");
}

export const adminTypesRouter = Router();
adminTypesRouter.use(...requireAdmin);

adminTypesRouter.get("/", async (req, res) => {
  const [types, categories, counts] = await Promise.all([
    ProductType.find().sort({ _id: 1 }).lean(),
    Category.find({}, { name: 1, productType: 1 }).lean(),
    Product.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $group: { _id: "$category", n: { $sum: 1 } } },
    ]),
  ]);
  const t = (text: Parameters<typeof inLocale>[0]) => inLocale(text, req.locale);
  const body: z.infer<typeof adminType>[] = types.map((type) => {
    const using = categories.filter((c) => c.productType.equals(type._id));
    return {
      id: String(type._id),
      name: type.name,
      fields: [...type.fields]
        .sort((a, b) => Number(a.removed) - Number(b.removed))
        .map((f) => ({
          key: f.key,
          label: t(f.label),
          kind: f.kind,
          unit: f.unit ?? undefined,
          choices: f.choices?.map((c) => ({ key: c.key, label: t(c.label) })),
          required: f.required,
          filter: f.filter,
          translated: f.translated,
          axis: f.axis,
          removed: f.removed,
        })),
      categories: using.map((c) => t(c.name)),
      products: counts
        .filter((n) => using.some((c) => c._id.equals(n._id)))
        .reduce((sum, n) => sum + n.n, 0),
    };
  });
  res.json({ types: body });
});

adminTypesRouter.post("/", validate({ body: typeBody }), async (req, res) => {
  const input = req.body as z.infer<typeof typeBody>;
  await checkName(input.name);
  const type = await ProductType.create({
    name: input.name,
    fields: buildFields([], input.fields, req.locale),
  });
  res.status(201).json({ id: String(type._id), name: type.name });
});

adminTypesRouter.patch("/:id", validate({ params: idParams, body: typeEdit }), async (req, res) => {
  const input = req.body as z.infer<typeof typeEdit>;
  const type = await ProductType.findById(req.params.id);
  if (!type) throw new HttpError(404, "not_found", "No such product type");
  if (input.name) {
    await checkName(input.name, type._id);
    type.name = input.name;
  }
  if (input.fields) type.set("fields", buildFields(type.fields, input.fields, req.locale));
  await type.save();
  res.json({ id: String(type._id), name: type.name });
});

const saved = z.object({ id: z.string(), name: z.string() });
const rules = errorResponse(
  "Invalid input: an empty name, two fields with one name, a choice field with fewer than 2 choices, or a field's kind changed",
);

export const adminTypesPaths: ZodOpenApiPathsObject = {
  "/api/admin/types": {
    get: {
      summary: "Every product type with its fields, the categories using it and their products",
      responses: {
        "200": { description: "The types", content: json(z.object({ types: z.array(adminType) })) },
        ...adminErrors,
      },
    },
    post: {
      summary: "Add a product type",
      requestBody: { content: json(typeBody) },
      responses: {
        "201": { description: "Added", content: json(saved) },
        "400": rules,
        ...adminErrors,
        "409": errorResponse("The name is taken (duplicate_name)"),
      },
    },
  },
  "/api/admin/types/{id}": {
    patch: {
      summary: "Rename a product type or change its fields",
      requestParams: { path: idParams },
      requestBody: { content: json(typeEdit) },
      responses: {
        "200": { description: "Saved", content: json(saved) },
        "400": rules,
        ...adminErrors,
        "404": errorResponse("No such product type"),
        "409": errorResponse("The name is taken (duplicate_name)"),
      },
    },
  },
};
