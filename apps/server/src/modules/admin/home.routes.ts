import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { errorResponse } from "../../lib/openapi.js";
import { inLocale } from "../../lib/translated.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Category } from "../catalog/category.model.js";
import { Product } from "../catalog/product.model.js";
import { HomeContent, SECTIONS } from "../home/home.model.js";
import { adminErrors, nextText, requireAdmin, type Text } from "./admin.js";

const MAX_SLIDES = 6;
const MAX_DEALS = 12;

const objectId = z.string().regex(/^[0-9a-f]{24}$/, "Not an id");
const homeBody = z
  .object({
    slides: z
      .array(
        z.object({
          title: z.string().trim().min(2, "2 to 80 characters").max(80, "2 to 80 characters"),
          product: objectId,
          on: z.boolean(),
        }),
      )
      .max(MAX_SLIDES, `Up to ${MAX_SLIDES} slides`)
      .meta({ description: "In order; titles in the admin's language" }),
    sections: z
      .array(
        z.object({
          type: z.enum(SECTIONS),
          category: z.string().optional().meta({ description: "A category rail's category slug" }),
          on: z.boolean(),
        }),
      )
      .refine((s) => s.every((x) => x.type !== "category_rail" || x.category), {
        message: "A category rail needs its category",
      })
      .meta({ description: "In the order of the page" }),
    flashDeals: z.object({
      endsAt: z.iso.datetime(),
      products: z.array(objectId).max(MAX_DEALS, `Up to ${MAX_DEALS} deals`),
    }),
  })
  .meta({ description: "The whole page as it will be published" });

const productRef = z.object({ id: z.string(), slug: z.string(), title: z.string() });
const homeResponse = z.object({
  slides: z.array(z.object({ title: z.string(), product: productRef, on: z.boolean() })),
  sections: z.array(
    z.object({ type: z.enum(SECTIONS), category: z.string().optional(), on: z.boolean() }),
  ),
  flashDeals: z.object({ endsAt: z.iso.datetime(), products: z.array(productRef) }),
  unpublished: z
    .boolean()
    .meta({ description: "Saved changes that the home page does not show yet" }),
});

/** The draft, or the published page when there is no draft. */
async function editable() {
  const [draft, home] = await Promise.all([
    HomeContent.findById("draft").lean(),
    HomeContent.findById("home").lean(),
  ]);
  const content = draft ?? home;
  if (!content) throw new HttpError(404, "not_found", "The home page has no content yet");
  return { content, unpublished: !!draft };
}

async function view(locale: Parameters<typeof inLocale>[1]): Promise<z.infer<typeof homeResponse>> {
  const { content, unpublished } = await editable();
  const deals = content.flashDeals!; // required in the schema
  const ids = [...content.slides.map((s) => s.product), ...deals.products];
  const products = await Product.find({ _id: { $in: ids } }, { slug: 1, title: 1 }).lean();
  const ref = (id: Types.ObjectId) => {
    const p = products.find((x) => x._id.equals(id));
    return { id: String(id), slug: p?.slug ?? "", title: p ? inLocale(p.title, locale) : "" };
  };
  return {
    slides: content.slides.map((s) => ({
      title: inLocale(s.title, locale),
      product: ref(s.product),
      on: s.on !== false,
    })),
    sections: content.sections.map((s) => ({
      type: s.type,
      category: s.category ?? undefined,
      on: s.on !== false,
    })),
    flashDeals: {
      endsAt: deals.endsAt.toISOString(),
      products: deals.products.map(ref),
    },
    unpublished,
  };
}

export const adminHomeRouter = Router();
adminHomeRouter.use(...requireAdmin);

adminHomeRouter.get("/", async (req, res) => {
  res.json(await view(req.locale));
});

adminHomeRouter.put("/", validate({ body: homeBody }), async (req, res) => {
  const input = req.body as z.infer<typeof homeBody>;
  const products = [
    ...new Set([...input.slides.map((s) => s.product), ...input.flashDeals.products]),
  ];
  const slugs = input.sections.flatMap((s) => (s.category ? [s.category] : []));
  const [found, categories] = await Promise.all([
    Product.countDocuments({ _id: { $in: products } }),
    Category.countDocuments({ slug: { $in: slugs } }),
  ]);
  const fields: Record<string, string> = {};
  if (found !== products.length) fields.slides = "Pick products from the catalog";
  if (categories !== new Set(slugs).size) fields.sections = "Pick categories from the catalog";
  if (Object.keys(fields).length) {
    throw new HttpError(400, "invalid_input", "Some fields are not valid", fields);
  }
  const { content } = await editable();
  // A slide keeps its other languages while its title stays, matched by its product.
  const slides = input.slides.map((s) => {
    const old = content.slides.find((x) => String(x.product) === s.product)?.title as
      Text | undefined;
    return { title: nextText(old, req.locale, s.title), product: s.product, on: s.on };
  });
  await HomeContent.replaceOne(
    { _id: "draft" },
    {
      slides,
      sections: input.sections,
      flashDeals: {
        endsAt: new Date(input.flashDeals.endsAt),
        products: input.flashDeals.products,
      },
    },
    { upsert: true, runValidators: true },
  );
  res.json(await view(req.locale));
});

adminHomeRouter.post("/publish", async (req, res) => {
  const draft = await HomeContent.findById("draft").lean();
  if (!draft) throw new HttpError(409, "nothing_to_publish", "There are no changes to publish");
  const { _id, ...content } = draft;
  void _id;
  await HomeContent.replaceOne({ _id: "home" }, content, { upsert: true });
  await HomeContent.deleteOne({ _id: "draft" });
  res.json(await view(req.locale));
});

export const adminHomePaths: ZodOpenApiPathsObject = {
  "/api/admin/home": {
    get: {
      summary: "The home page content to edit: the draft, or the published page if none",
      responses: {
        "200": { description: "The content", content: json(homeResponse) },
        ...adminErrors,
        "404": errorResponse("The home page has no content yet"),
      },
    },
    put: {
      summary: "Save the whole page as a draft; the home page changes only on Publish",
      requestBody: { content: json(homeBody) },
      responses: {
        "200": { description: "Saved", content: json(homeResponse) },
        "400": errorResponse("A product or category that does not exist, or a list too long"),
        ...adminErrors,
      },
    },
  },
  "/api/admin/home/publish": {
    post: {
      summary: "Publish the draft: the home page shows it from now on",
      responses: {
        "200": { description: "Published", content: json(homeResponse) },
        ...adminErrors,
        "409": errorResponse("No draft (nothing_to_publish)"),
      },
    },
  },
};
