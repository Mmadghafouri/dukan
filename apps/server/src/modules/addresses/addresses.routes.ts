import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Address, ADDRESS_LABELS } from "./address.model.js";

const MAX_ADDRESSES = 20;

const text = (max: number) => z.string().trim().min(1).max(max);
const fields = z.object({
  label: z.enum(ADDRESS_LABELS),
  fullName: text(80),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{6,20}$/, "Not a phone number"),
  street: text(120),
  building: z.string().trim().max(120).optional(),
  city: text(80),
  country: text(80),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
const addBody = fields.extend({ isDefault: z.boolean().default(false) });
const patchBody = fields
  .partial()
  .extend({
    isDefault: z
      .literal(true)
      .optional()
      .meta({ description: "Make it the default; to change the default, set it on another" }),
  })
  .refine((b) => Object.keys(b).length > 0, { message: "Send at least one field" });
const idParams = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/, "Not an address id") });

const address = fields.extend({ id: z.string(), isDefault: z.boolean() }).meta({ id: "Address" });
const addressList = z.object({ addresses: z.array(address) });

type AddressShape = z.infer<typeof address>;

/** The user's addresses, the default first, then oldest first. */
async function listOf(user: Types.ObjectId) {
  const docs = await Address.find({ user }).sort({ isDefault: -1, createdAt: 1 }).lean();
  const addresses: AddressShape[] = docs.map((a) => ({
    id: String(a._id),
    label: a.label,
    fullName: a.fullName,
    phone: a.phone,
    street: a.street,
    ...(a.building && { building: a.building }),
    city: a.city,
    country: a.country,
    lat: a.lat,
    lng: a.lng,
    isDefault: a.isDefault,
  }));
  return { addresses };
}

async function makeDefault(user: Types.ObjectId, id: Types.ObjectId) {
  await Address.updateMany({ user, _id: { $ne: id } }, { isDefault: false });
  await Address.updateOne({ _id: id }, { isDefault: true });
}

async function ownAddress(user: Types.ObjectId, id: string) {
  const found = await Address.findOne({ _id: id, user });
  if (!found) throw new HttpError(404, "not_found", "No such address");
  return found;
}

export const addressesRouter = Router();
addressesRouter.use(requireAuth);

addressesRouter.get("/", async (req, res) => {
  res.json(await listOf(req.user!._id));
});

addressesRouter.post("/", validate({ body: addBody }), async (req, res) => {
  const user = req.user!._id;
  const { isDefault, ...body } = req.body as z.infer<typeof addBody>;
  const count = await Address.countDocuments({ user });
  if (count >= MAX_ADDRESSES) {
    throw new HttpError(409, "too_many", `You can keep up to ${MAX_ADDRESSES} addresses`);
  }
  const created = await Address.create({ ...body, user });
  if (isDefault || count === 0) await makeDefault(user, created._id);
  res.status(201).json(await listOf(user));
});

addressesRouter.patch("/:id", validate({ params: idParams, body: patchBody }), async (req, res) => {
  const user = req.user!._id;
  const { isDefault, ...body } = req.body as z.infer<typeof patchBody>;
  const found = await ownAddress(user, (req.params as z.infer<typeof idParams>).id);
  found.set(body);
  await found.save();
  if (isDefault) await makeDefault(user, found._id);
  res.json(await listOf(user));
});

addressesRouter.post("/:id/default", validate({ params: idParams }), async (req, res) => {
  const user = req.user!._id;
  const found = await ownAddress(user, (req.params as z.infer<typeof idParams>).id);
  await makeDefault(user, found._id);
  res.json(await listOf(user));
});

addressesRouter.delete("/:id", validate({ params: idParams }), async (req, res) => {
  const user = req.user!._id;
  const found = await ownAddress(user, (req.params as z.infer<typeof idParams>).id);
  await found.deleteOne();
  if (found.isDefault) {
    const next = await Address.findOne({ user }).sort({ createdAt: -1 });
    if (next) await makeDefault(user, next._id);
  }
  res.json(await listOf(user));
});

const listOk = { description: "The addresses, the default first", content: json(addressList) };
const signIn = errorResponse("Not signed in");
const notFound = errorResponse("No such address");
const invalid = errorResponse("Invalid input");

export const addressesPaths: ZodOpenApiPathsObject = {
  "/api/addresses": {
    get: { summary: "The buyer's addresses", responses: { "200": listOk, "401": signIn } },
    post: {
      summary: "Add an address; the first one becomes the default",
      requestBody: { content: json(addBody) },
      responses: {
        "201": listOk,
        "400": invalid,
        "401": signIn,
        "409": errorResponse(`Already ${MAX_ADDRESSES} addresses`),
      },
    },
  },
  "/api/addresses/{id}": {
    patch: {
      summary: "Edit an address",
      requestParams: { path: idParams },
      requestBody: { content: json(patchBody) },
      responses: { "200": listOk, "400": invalid, "401": signIn, "404": notFound },
    },
    delete: {
      summary: "Delete an address; if it was the default, the newest other one takes over",
      requestParams: { path: idParams },
      responses: { "200": listOk, "400": invalid, "401": signIn, "404": notFound },
    },
  },
  "/api/addresses/{id}/default": {
    post: {
      summary: "Make an address the default",
      requestParams: { path: idParams },
      responses: { "200": listOk, "400": invalid, "401": signIn, "404": notFound },
    },
  },
};
