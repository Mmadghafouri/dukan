import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Category } from "../catalog/category.model.js";
import { Product } from "../catalog/product.model.js";
import { Discount, DISCOUNT_KINDS, DISCOUNT_SCOPES } from "../discounts/discount.model.js";
import { Store } from "../stores/store.model.js";
import { adminErrors, idParams, requireAdmin } from "./admin.js";
import { platformByPackage } from "./finance.routes.js";

const STATES = ["active", "scheduled", "paused", "ended"] as const;
type State = (typeof STATES)[number];

const objectId = z.string().regex(/^[0-9a-f]{24}$/, "Not an id");
const count = z.int().min(1, "At least 1");
const cents = z.int().min(1, "More than $0");

// No defaults here: zod applies them inside .partial() too, and an edit must leave unsent fields.
const fields = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{4,16}$/, "Use 4 to 16 letters or numbers for the code"),
  kind: z.enum(DISCOUNT_KINDS),
  percent: z.int().min(1, "1% to 100%").max(100, "1% to 100%").nullable().optional(),
  maxCents: cents
    .nullable()
    .optional()
    .meta({ description: "Percent codes: the most it takes off" }),
  amountCents: cents.nullable().optional().meta({ description: "Fixed codes: the amount off" }),
  scope: z
    .object({ kind: z.enum(DISCOUNT_SCOPES), id: objectId.optional() })
    .meta({ description: "A category includes its subcategories; no id for the whole cart" }),
  minTotalCents: z.int().min(0, "Not below $0"),
  startsAt: z.iso.datetime().optional().meta({ description: "Now when left out" }),
  endsAt: z.iso.datetime().nullable().optional(),
  maxUses: count.nullable().optional(),
  maxUsesPerUser: count.nullable().optional(),
  firstOrderOnly: z.boolean(),
  active: z.boolean().meta({ description: "Off is Paused" }),
  showOnDeals: z.boolean().meta({ description: "Listed in the Deals banner while it works" }),
});
/** The New code form. Null clears an optional limit when editing. */
const codeFields = fields.extend({
  scope: fields.shape.scope.default({ kind: "cart" }),
  minTotalCents: fields.shape.minTotalCents.default(0),
  firstOrderOnly: fields.shape.firstOrderOnly.default(false),
  active: fields.shape.active.default(true),
  showOnDeals: fields.shape.showOnDeals.default(false),
});
type Fields = z.infer<typeof codeFields>;
const editBody = fields
  .omit({ code: true })
  .partial()
  .meta({ description: "Only what changes; the code itself stays. { active } alone pauses" });

const adminCode = z.object({
  id: z.string(),
  code: z.string(),
  kind: z.enum(DISCOUNT_KINDS),
  percent: z.int().optional(),
  maxCents: z.int().optional(),
  amountCents: z.int().optional(),
  scope: z.object({
    kind: z.enum(DISCOUNT_SCOPES),
    id: z.string().optional(),
    name: z.string().optional().meta({ description: "The category, product or store" }),
  }),
  minTotalCents: z.int(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime().optional(),
  maxUses: z.int().optional(),
  maxUsesPerUser: z.int().optional(),
  firstOrderOnly: z.boolean(),
  active: z.boolean(),
  showOnDeals: z.boolean(),
  usedCount: z.int(),
  costCents: z.int().meta({ description: "What it has cost the platform, from the ledger" }),
  state: z.enum(STATES),
});
const listQuery = z.object({ state: z.enum(["all", ...STATES]).default("all") });
const listResponse = z.object({
  counts: z.record(z.enum(["all", ...STATES]), z.int()),
  codes: z.array(adminCode),
});

type Saved = Omit<Fields, "code" | "startsAt" | "endsAt"> & {
  startsAt: Date;
  endsAt?: Date | null;
  usedCount?: number;
};

const SCOPE_MODELS = { category: Category, product: Product, store: Store } as const;

/** The form rules that look at more than one field, or at the database. */
async function formErrors(v: Saved) {
  const e: Record<string, string> = {};
  if (v.kind === "percent") {
    if (!v.percent) e.percent = "Enter how much it takes off";
    if (v.amountCents != null) e.amountCents = "A percent code has no amount";
  } else {
    if (!v.amountCents) e.amountCents = "Enter how much it takes off";
    if (v.percent != null) e.percent = "A fixed code has no percent";
    if (v.maxCents != null) e.maxCents = "Only for percent codes";
  }
  if (v.scope.kind === "cart") {
    if (v.scope.id) e["scope.id"] = "A whole-cart code applies to nothing in particular";
  } else if (
    !v.scope.id ||
    !(await (SCOPE_MODELS[v.scope.kind] as typeof Category).exists({ _id: v.scope.id }))
  ) {
    e["scope.id"] = `Pick a ${v.scope.kind}`;
  }
  if (v.endsAt && v.endsAt <= v.startsAt) e.endsAt = "The end must be after the start";
  if (v.maxUses && v.maxUsesPerUser && v.maxUsesPerUser > v.maxUses) {
    e.maxUsesPerUser = "Not more than the total uses";
  }
  if (v.maxUses && v.usedCount && v.maxUses < v.usedCount) {
    e.maxUses = `It was used ${v.usedCount} times already`;
  }
  if (Object.keys(e).length)
    throw new HttpError(400, "invalid_input", "Some fields are not valid", e);
}

export function stateOf(
  d: {
    active: boolean;
    startsAt: Date;
    endsAt?: Date | null;
    maxUses?: number | null;
    usedCount: number;
  },
  now = new Date(),
): State {
  if ((d.endsAt && d.endsAt <= now) || (d.maxUses && d.usedCount >= d.maxUses)) return "ended";
  if (d.startsAt > now) return "scheduled";
  return d.active ? "active" : "paused";
}

/** null clears a limit, as $unset; undefined leaves it. */
function toUpdate(input: Partial<Fields>) {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, 1> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue;
    if (v === null) $unset[k] = 1;
    else $set[k] = k === "startsAt" || k === "endsAt" ? new Date(v as string) : v;
  }
  return { $set, $unset };
}

async function list(locale: Parameters<typeof inLocale>[1]) {
  const [codes, { discount }] = await Promise.all([
    Discount.find().sort({ createdAt: -1, _id: -1 }).lean(),
    platformByPackage(),
  ]);
  const ids = (kind: string) => codes.filter((c) => c.scope?.kind === kind).map((c) => c.scope!.id);
  const [cats, products, stores] = await Promise.all([
    Category.find({ _id: { $in: ids("category") } }, { name: 1 }).lean(),
    Product.find({ _id: { $in: ids("product") } }, { title: 1 }).lean(),
    Store.find({ _id: { $in: ids("store") } }, { name: 1 }).lean(),
  ]);
  const nameOf = (kind: string, id?: unknown) => {
    const same = (x: { _id: unknown }) => String(x._id) === String(id);
    if (kind === "category") return inLocale(cats.find(same)?.name ?? {}, locale);
    if (kind === "product") return inLocale(products.find(same)?.title ?? {}, locale);
    if (kind === "store") return stores.find(same)?.name;
    return undefined;
  };
  return codes.map((c): z.infer<typeof adminCode> => ({
    id: String(c._id),
    code: c.code,
    kind: c.kind,
    percent: c.percent ?? undefined,
    maxCents: c.maxCents ?? undefined,
    amountCents: c.amountCents ?? undefined,
    scope: {
      kind: c.scope?.kind ?? "cart",
      id: c.scope?.id ? String(c.scope.id) : undefined,
      name: nameOf(c.scope?.kind ?? "cart", c.scope?.id),
    },
    minTotalCents: c.minTotalCents,
    startsAt: c.startsAt.toISOString(),
    endsAt: c.endsAt?.toISOString(),
    maxUses: c.maxUses ?? undefined,
    maxUsesPerUser: c.maxUsesPerUser ?? undefined,
    firstOrderOnly: c.firstOrderOnly,
    active: c.active,
    showOnDeals: c.showOnDeals ?? false,
    usedCount: c.usedCount,
    costCents: discount.get(c.code) ?? 0,
    state: stateOf(c),
  }));
}

const oneCode = async (id: string, locale: Parameters<typeof inLocale>[1]) =>
  (await list(locale)).find((c) => c.id === id)!;

export const adminDiscountsRouter = Router();
adminDiscountsRouter.use(...requireAdmin);

adminDiscountsRouter.get("/", validate({ query: listQuery }), async (req, res) => {
  const { state } = req.query as unknown as z.infer<typeof listQuery>;
  const codes = await list(req.locale);
  const body: z.infer<typeof listResponse> = {
    counts: Object.fromEntries([
      ["all", codes.length],
      ...STATES.map((s) => [s, codes.filter((c) => c.state === s).length]),
    ]),
    codes: state === "all" ? codes : codes.filter((c) => c.state === state),
  };
  res.json(body);
});

adminDiscountsRouter.post("/", validate({ body: codeFields }), async (req, res) => {
  const input = req.body as Fields;
  const startsAt = input.startsAt ? new Date(input.startsAt) : new Date();
  const endsAt = input.endsAt ? new Date(input.endsAt) : undefined;
  await formErrors({ ...input, startsAt, endsAt });
  if (await Discount.exists({ code: input.code })) {
    throw new HttpError(400, "invalid_input", "Some fields are not valid", {
      code: `${input.code} already exists. Pick another code`,
    });
  }
  const { $set } = toUpdate({ ...input, startsAt: startsAt.toISOString() });
  const created = await Discount.create($set);
  res.status(201).json(await oneCode(String(created._id), req.locale));
});

adminDiscountsRouter.patch(
  "/:id",
  validate({ params: idParams, body: editBody }),
  async (req, res) => {
    const input = req.body as Partial<Fields>;
    const doc = await Discount.findById(req.params.id).lean();
    if (!doc) throw new HttpError(404, "not_found", "No such code");
    // The rules apply to the code as it will be, after the change.
    const { $set, $unset } = toUpdate(input);
    const merged = { ...doc, ...$set } as Record<string, unknown>;
    for (const k of Object.keys($unset)) delete merged[k];
    await formErrors(merged as unknown as Saved);
    await Discount.updateOne({ _id: doc._id }, { $set, $unset });
    res.json(await oneCode(String(doc._id), req.locale));
  },
);

const codeErrors = {
  ...adminErrors,
  "400": errorResponse("A form rule fails; `fields` says which"),
};

export const adminDiscountsPaths: ZodOpenApiPathsObject = {
  "/api/admin/discounts": {
    get: {
      summary: "Every discount code, newest first, with state, uses and cost",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "The codes", content: json(listResponse) },
        "400": errorResponse("Invalid query"),
        ...adminErrors,
      },
    },
    post: {
      summary: "Make a discount code",
      requestBody: { content: json(codeFields) },
      responses: { "201": { description: "Made", content: json(adminCode) }, ...codeErrors },
    },
  },
  "/api/admin/discounts/{id}": {
    patch: {
      summary: "Change a code's terms, or pause and resume it",
      requestParams: { path: idParams },
      requestBody: { content: json(editBody) },
      responses: {
        "200": { description: "Saved", content: json(adminCode) },
        ...codeErrors,
        "404": errorResponse("No such code"),
      },
    },
  },
};
