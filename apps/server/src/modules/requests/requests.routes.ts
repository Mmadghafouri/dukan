import express, { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { startProcessing } from "../../jobs/advance.js";
import { blobConfigured, putImage, sniffImage } from "../../lib/blob.js";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Category } from "../catalog/category.model.js";
import { Store } from "../stores/store.model.js";
import { MAX_IMAGE_BYTES } from "../uploads/uploads.routes.js";
import { AdminRequest, type AdminRequestDoc } from "./admin-request.model.js";
import { CATEGORY_REQUEST_STATUSES, CategoryRequest } from "./category-request.model.js";
import {
  BANKS,
  COUNTRIES,
  ID_TYPES,
  SELL_CONDITIONS,
  SELLER_REQUEST_STATUSES,
  SellerRequest,
  STARTING_SIZES,
  type SellerRequestDoc,
} from "./seller-request.model.js";

const image = (description: string) =>
  z.file().max(MAX_IMAGE_BYTES, "Use a file under 5 MB").meta({ description });

/** The five parts of A v2 · Become a seller, as multipart form data. */
const sellerForm = z.object({
  name: z.string().trim().min(3, "3 to 40 characters").max(40, "3 to 40 characters"),
  logo: image("JPEG, PNG or WebP, up to 5 MB; kept as the store's logo"),
  description: z.string().trim().min(20, "20 to 160 characters").max(160, "20 to 160 characters"),
  categories: z
    .array(z.string().trim().min(1).max(60))
    .min(1, "Pick at least one category")
    .max(3, "Pick up to 3 categories")
    .meta({ description: "Category slugs; send the field once per category" }),
  condition: z.enum(SELL_CONDITIONS),
  startingSize: z.enum(STARTING_SIZES),
  email: z.email("Enter a contact email"),
  phone: z
    .string()
    .trim()
    .refine((p) => p.replace(/\D/g, "").length >= 10, "At least 10 digits"),
  country: z.enum(COUNTRIES),
  city: z.string().trim().min(2, "Enter your city").max(60),
  idType: z.enum(ID_TYPES),
  idNumber: z.string().trim().min(6, "Enter the document number").max(30),
  idFront: image("JPEG or PNG, up to 5 MB; checked and not kept"),
  idBack: image("JPEG or PNG, up to 5 MB; checked and not kept"),
  holder: z.string().trim().min(3, "Enter the account holder").max(80),
  bank: z.enum(BANKS),
  iban: z
    .string()
    .transform((s) => s.replace(/\s/g, "").toUpperCase())
    .pipe(z.string().regex(/^IQ\d{2}[A-Z0-9]{19}$/, "Starts with IQ and has 23 characters")),
  agree: z.literal("true", "Agree to the seller terms"),
});
type SellerForm = z.infer<typeof sellerForm>;

const sellerRequestView = z
  .object({
    id: z.string(),
    status: z.enum(SELLER_REQUEST_STATUSES),
    rejectReason: z.string().optional(),
    name: z.string(),
    categories: z.array(z.string()).meta({ description: "Category slugs" }),
    email: z.string(),
    phone: z.string(),
    country: z.enum(COUNTRIES),
    city: z.string(),
    history: z.array(z.object({ status: z.enum(SELLER_REQUEST_STATUSES), at: z.iso.datetime() })),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "SellerRequest" });
const latestResponse = z.object({ request: sellerRequestView.nullable() });

// `categories` holds the request's category slugs (the model keeps ids).
const view = (r: SellerRequestDoc, categories: string[]): z.infer<typeof sellerRequestView> => ({
  id: String(r._id),
  status: r.status,
  rejectReason: r.rejectReason ?? undefined,
  name: r.name,
  categories,
  email: r.email,
  phone: r.phone,
  country: r.country,
  city: r.city,
  history: r.history.map((h) => ({ status: h.status!, at: h.at!.toISOString() })),
  createdAt: r.createdAt.toISOString(),
});

// Three images of up to 5 MB and the text fields.
const MAX_FORM_BYTES = 3 * MAX_IMAGE_BYTES + 64 * 1024;

/** Reads a multipart body into req.body: one value per field, a list for `categories`. */
const readForm: RequestHandler = async (req, _res, next) => {
  if (!Buffer.isBuffer(req.body)) {
    throw new HttpError(415, "not_a_form", "Send the request as multipart/form-data");
  }
  let form: FormData;
  try {
    form = await new Response(new Uint8Array(req.body), {
      headers: { "content-type": req.get("content-type")! },
    }).formData();
  } catch {
    throw new HttpError(400, "bad_form", "The form data could not be read");
  }
  const body: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    body[key] = key === "categories" ? form.getAll(key) : form.get(key);
  }
  req.body = body;
  next();
};

/** The bytes of an uploaded file, or a field error if they are not one of `types`. */
async function checkedImage(file: File, field: string, types: string[]) {
  const data = Buffer.from(await file.arrayBuffer());
  const found = sniffImage(data);
  if (!found || !types.includes(found.type)) {
    const names = types.map((t) => t.split("/")[1]!.toUpperCase()).join(" or ");
    throw new HttpError(400, "invalid_input", "Some fields are not valid", {
      [field]: `Use a ${names} image`,
    });
  }
  return { data, found };
}

export const requestsRouter = Router();
requestsRouter.use(requireAuth);

requestsRouter.get("/seller", async (req, res) => {
  const latest = await SellerRequest.findOne({ user: req.user!._id }).sort({ createdAt: -1 });
  const slugs = latest
    ? (await Category.find({ _id: { $in: latest.categories } }, { slug: 1 }).lean()).map(
        (c) => c.slug,
      )
    : [];
  const body: z.infer<typeof latestResponse> = { request: latest ? view(latest, slugs) : null };
  res.json(body);
});

requestsRouter.post(
  "/seller",
  express.raw({ type: "multipart/form-data", limit: MAX_FORM_BYTES }),
  readForm,
  validate({ body: sellerForm }),
  async (req, res) => {
    const form = req.body as SellerForm;
    const user = req.user!;
    if (await Store.exists({ owner: user._id })) {
      throw new HttpError(409, "has_store", "This account already has a store");
    }
    if (await SellerRequest.exists({ user: user._id, status: "pending" })) {
      throw new HttpError(409, "request_open", "You already have a request in review");
    }
    const slugs = [...new Set(form.categories)];
    const categories = await Category.find({ slug: { $in: slugs } }).distinct("_id");
    if (categories.length !== slugs.length) {
      throw new HttpError(400, "invalid_input", "Some fields are not valid", {
        categories: "Pick categories from the list",
      });
    }
    const logo = await checkedImage(form.logo, "logo", ["image/jpeg", "image/png", "image/webp"]);
    // The identity photos are only checked: they are never stored.
    await checkedImage(form.idFront, "idFront", ["image/jpeg", "image/png"]);
    await checkedImage(form.idBack, "idBack", ["image/jpeg", "image/png"]);
    if (!blobConfigured()) throw new HttpError(503, "uploads_off", "Image uploads are not set up");

    let created: SellerRequestDoc;
    try {
      created = await SellerRequest.create({
        user: user._id,
        history: [{ status: "pending", at: new Date() }],
        locale: user.locale,
        name: form.name,
        logo: await putImage(`stores/${user.id}`, logo.data, logo.found),
        description: form.description,
        categories,
        condition: form.condition,
        startingSize: form.startingSize,
        email: form.email,
        phone: form.phone,
        country: form.country,
        city: form.city,
        identity: { type: form.idType, numberLast4: form.idNumber.slice(-4), provided: true },
        payout: { holder: form.holder, bank: form.bank, iban: form.iban },
      });
    } catch (err) {
      // Two requests sent at once: the one-open-request index keeps one.
      if ((err as { code?: number }).code === 11000) {
        throw new HttpError(409, "request_open", "You already have a request in review");
      }
      throw err;
    }
    await startProcessing("seller_request", String(created._id), "pending");
    res.status(201).json(view(created, slugs));
  },
);

const adminForm = z
  .object({
    reason: z.string().trim().min(20, "20 to 300 characters").max(300, "20 to 300 characters"),
  })
  .meta({ id: "AdminRequestInput" });

const adminRequestView = z
  .object({
    id: z.string(),
    status: z.enum(SELLER_REQUEST_STATUSES),
    rejectReason: z.string().optional(),
    reason: z.string(),
    history: z.array(z.object({ status: z.enum(SELLER_REQUEST_STATUSES), at: z.iso.datetime() })),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "AdminRequest" });
const latestAdminResponse = z.object({ request: adminRequestView.nullable() });

const adminView = (r: AdminRequestDoc): z.infer<typeof adminRequestView> => ({
  id: String(r._id),
  status: r.status,
  rejectReason: r.rejectReason ?? undefined,
  reason: r.reason,
  history: r.history.map((h) => ({ status: h.status!, at: h.at!.toISOString() })),
  createdAt: r.createdAt.toISOString(),
});

requestsRouter.get("/admin", async (req, res) => {
  const latest = await AdminRequest.findOne({ user: req.user!._id }).sort({ createdAt: -1 });
  const body: z.infer<typeof latestAdminResponse> = { request: latest ? adminView(latest) : null };
  res.json(body);
});

requestsRouter.post("/admin", validate({ body: adminForm }), async (req, res) => {
  const { reason } = req.body as z.infer<typeof adminForm>;
  const user = req.user!;
  if (user.roles.includes("superadmin")) {
    throw new HttpError(409, "already_admin", "You are already a Super-admin");
  }
  let created: AdminRequestDoc;
  try {
    created = await AdminRequest.create({
      user: user._id,
      history: [{ status: "pending", at: new Date() }],
      reason,
    });
  } catch (err) {
    // The one-open-request index.
    if ((err as { code?: number }).code === 11000) {
      throw new HttpError(409, "request_open", "You already have a request in review");
    }
    throw err;
  }
  await startProcessing("admin_request", String(created._id), "pending");
  res.status(201).json(adminView(created));
});

const categoryForm = z.object({
  name: z.string().trim().min(2, "2 to 40 characters").max(40, "2 to 40 characters"),
  parent: z
    .string()
    .optional()
    .meta({ description: "The slug of the category it goes under; leave out for a top-level one" }),
  note: z.string().trim().min(3, "Say what you will list there").max(300),
});

const categoryRequestView = z
  .object({
    id: z.string(),
    status: z.enum(CATEGORY_REQUEST_STATUSES),
    name: z.string(),
    parent: z.string().optional().meta({ description: "Slug" }),
    note: z.string(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "CategoryRequest" });

requestsRouter.post(
  "/category",
  requireRole("seller"),
  validate({ body: categoryForm }),
  async (req, res) => {
    const input = req.body as z.infer<typeof categoryForm>;
    const store = await Store.findOne({ owner: req.user!._id }, { _id: 1 }).lean();
    if (!store) throw new HttpError(404, "no_store", "This account has no store");
    const parent = input.parent ? await Category.findOne({ slug: input.parent }).lean() : null;
    if (input.parent && !parent) {
      throw new HttpError(400, "invalid_input", "Some fields are not valid", {
        parent: "Pick a category from the list",
      });
    }
    const created = await CategoryRequest.create({
      user: req.user!._id,
      store: store._id,
      locale: req.locale,
      name: input.name,
      parent: parent?._id,
      note: input.note,
    });
    // Never auto-processed: it waits for an admin.
    const body: z.infer<typeof categoryRequestView> = {
      id: String(created._id),
      status: created.status,
      name: created.name,
      parent: parent?.slug,
      note: created.note,
      createdAt: created.createdAt.toISOString(),
    };
    res.status(201).json(body);
  },
);

export const requestsPaths: ZodOpenApiPathsObject = {
  "/api/requests/category": {
    post: {
      summary: "Ask for a new category (sellers)",
      description:
        "Never approved automatically: it waits until a Super-admin adds the category with names in all four languages.",
      requestBody: { content: json(categoryForm) },
      responses: {
        "201": { description: "Sent, waiting for an admin", content: json(categoryRequestView) },
        "400": errorResponse("Invalid input or an unknown parent category"),
        "401": errorResponse("Not signed in"),
        "403": errorResponse("Not a seller"),
        "404": errorResponse("The account has no store"),
      },
    },
  },
  "/api/requests/seller": {
    get: {
      summary: "The signed-in user's latest Become a seller request, or null",
      responses: {
        "200": { description: "The latest request", content: json(latestResponse) },
        "401": errorResponse("Not signed in"),
      },
    },
    post: {
      summary: "Send a Become a seller request",
      description:
        "Multipart form data. Open to any account without a store, Super-admins included; one open request at a time. The identity photos are checked (JPEG or PNG under 5 MB) and thrown away: only that they were given and the number's last 4 characters are kept. Follows auto-processing: approval opens the store (its link made from the name) and adds the Seller role.",
      requestBody: { content: { "multipart/form-data": { schema: sellerForm } } },
      responses: {
        "201": { description: "Sent, waiting for review", content: json(sellerRequestView) },
        "400": errorResponse("Invalid input, a wrong file type or an unknown category"),
        "401": errorResponse("Not signed in"),
        "409": errorResponse("Already has a store (has_store) or an open request (request_open)"),
        "413": errorResponse("The form is over 15 MB"),
        "415": errorResponse("Not multipart/form-data (not_a_form)"),
        "503": errorResponse("Image uploads are not set up"),
      },
    },
  },
  "/api/requests/admin": {
    get: {
      summary: "The signed-in user's latest Become an admin request, or null",
      responses: {
        "200": { description: "The latest request", content: json(latestAdminResponse) },
        "401": errorResponse("Not signed in"),
      },
    },
    post: {
      summary: "Send a Become an admin request",
      description:
        "Open to any account that is not a Super-admin; one open request at a time. Follows auto-processing (approved after one step, or by a Super-admin while it is off): approval adds the Super-admin role.",
      requestBody: { content: json(adminForm) },
      responses: {
        "201": { description: "Sent, waiting for review", content: json(adminRequestView) },
        "400": errorResponse("Invalid input"),
        "401": errorResponse("Not signed in"),
        "409": errorResponse(
          "Already a Super-admin (already_admin) or an open request (request_open)",
        ),
      },
    },
  },
};
