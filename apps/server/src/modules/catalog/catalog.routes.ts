import { Router } from "express";
import type { Types } from "mongoose";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { inLocale } from "../../lib/translated.js";
import { json } from "../auth/auth.routes.js";
import type { Locale } from "../users/user.model.js";
import { Brand } from "./brand.model.js";
import { categoryTree, type CategoryNode } from "./category.model.js";
import { Product } from "./product.model.js";

const category = z
  .object({
    slug: z.string(),
    name: z.string(),
    icon: z.string().optional(),
    image: z.string().optional().meta({
      description: "Its own picture, else that of its best-selling product",
    }),
    count: z.int().meta({ description: "Live products in it and in everything below it" }),
    get children() {
      return z.array(category);
    },
  })
  .meta({ id: "Category" });
const categoriesResponse = z.object({ categories: z.array(category) });

const brandsResponse = z.object({
  brands: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      logo: z.string().optional(),
      categories: z.array(z.string()).meta({ description: "Slugs of the categories it sells in" }),
    }),
  ),
});

type Group = { _id: Types.ObjectId; count: number; image?: string | null };

function toCategory(
  { category: doc, children: nodes }: CategoryNode,
  groups: Map<string, Group>,
  locale: Locale,
): z.infer<typeof category> {
  const children = nodes.map((node) => toCategory(node, groups, locale));
  const own = groups.get(doc.id as string);
  return {
    slug: doc.slug,
    name: inLocale(doc.name, locale),
    icon: doc.icon ?? undefined,
    image: doc.image ?? own?.image ?? children.find((child) => child.image)?.image,
    count: children.reduce((sum, child) => sum + child.count, own?.count ?? 0),
    children,
  };
}

export const catalogRouter = Router();

catalogRouter.get("/categories", async (req, res) => {
  const [tree, groups] = await Promise.all([
    categoryTree(),
    Product.aggregate<Group>([
      { $match: { status: "live" } },
      { $sort: { soldCount: -1, _id: 1 } },
      // Only these fields: sorting whole products would hold every text in memory
      { $project: { category: 1, image: { $first: "$images" } } },
      { $group: { _id: "$category", count: { $sum: 1 }, image: { $first: "$image" } } },
    ]),
  ]);
  const byCategory = new Map(groups.map((g) => [String(g._id), g]));
  res.json({ categories: tree.map((node) => toCategory(node, byCategory, req.locale)) });
});

catalogRouter.get("/brands", async (_req, res) => {
  const [brands, groups] = await Promise.all([
    Brand.find({ hidden: { $ne: true } })
      .sort({ name: 1 })
      .populate<{ categories: { slug: string }[] }>("categories", "slug"),
    Product.aggregate<{ _id: Types.ObjectId; sold: number }>([
      { $match: { status: "live" } },
      { $group: { _id: "$brand", sold: { $sum: "$soldCount" } } },
    ]),
  ]);
  const sold = new Map(groups.map((g) => [String(g._id), g.sold]));
  const soldBy = (brand: { _id: Types.ObjectId }) => sold.get(String(brand._id)) ?? 0;
  res.json({
    brands: brands
      .sort((a, b) => soldBy(b) - soldBy(a))
      .map((b) => ({
        slug: b.slug,
        name: b.name,
        logo: b.logo ?? undefined,
        categories: b.categories.map((c) => c.slug),
      })),
  });
});

export const catalogPaths: ZodOpenApiPathsObject = {
  "/api/categories": {
    get: {
      summary: "The category tree, named in the language of Accept-Language",
      responses: { "200": { description: "The tree", content: json(categoriesResponse) } },
    },
  },
  "/api/brands": {
    get: {
      summary: "Every brand an admin has not switched off, best-selling first",
      responses: { "200": { description: "The brands", content: json(brandsResponse) } },
    },
  },
};
