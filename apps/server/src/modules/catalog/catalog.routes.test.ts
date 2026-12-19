import { Types } from "mongoose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { useTestDb } from "../../test/db.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import { Product, PRODUCT_STATUSES } from "./product.model.js";

useTestDb();
const app = createApp();

beforeAll(async () => {
  const id = new Types.ObjectId();
  const category = (slug: string, fa?: string, parent?: Types.ObjectId) =>
    Category.create({ name: { en: slug, fa }, slug, parent, icon: slug, productType: id });
  const electronics = await category("electronics", "الکترونیک");
  const phones = await category("phones", undefined, electronics._id);
  const foldables = await category("foldables", undefined, phones._id);
  await category("books");

  const brand = (name: string, categories: Types.ObjectId[]) =>
    Brand.create({ name, slug: name.toLowerCase(), categories });
  const aurel = await brand("Aurel", [phones._id]);
  const nova = await brand("Nova", [phones._id, foldables._id]);
  await brand("Empty", []);

  const product = (
    slug: string,
    on: { _id: Types.ObjectId },
    by: { _id: Types.ObjectId },
    soldCount: number,
    status: (typeof PRODUCT_STATUSES)[number] = "live",
  ) =>
    Product.create({
      title: { en: slug },
      slug,
      category: on._id,
      brand: by._id,
      soldCount,
      status,
      createdBy: id,
    });
  await product("a", electronics, aurel, 5);
  await product("b", phones, nova, 4);
  await product("c", foldables, nova, 4);
  // Not live: counts nowhere, and its sales do not lift Aurel above Nova.
  await product("d", phones, aurel, 100, "pending");
});

describe("GET /api/categories", () => {
  it("returns the tree, each count including the categories below", async () => {
    const res = await request(app).get("/api/categories");
    expect(res.status).toBe(200);
    const node = (slug: string, count: number, children: object[] = []) => ({
      slug,
      name: slug,
      icon: slug,
      count,
      children,
    });
    expect(res.body).toEqual({
      categories: [
        node("electronics", 3, [node("phones", 2, [node("foldables", 1)])]),
        node("books", 0),
      ],
    });
  });

  it("names them in the page's language, else in English", async () => {
    const res = await request(app).get("/api/categories").set("Accept-Language", "fa");
    expect(res.body.categories[0].name).toBe("الکترونیک");
    expect(res.body.categories[1].name).toBe("books");
  });
});

describe("GET /api/brands", () => {
  it("returns every brand with its category slugs, best-selling first", async () => {
    const res = await request(app).get("/api/brands");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      brands: [
        { slug: "nova", name: "Nova", categories: ["phones", "foldables"] },
        { slug: "aurel", name: "Aurel", categories: ["phones"] },
        { slug: "empty", name: "Empty", categories: [] },
      ],
    });
  });
});

it("describes both routes in the OpenAPI spec", async () => {
  const { body } = await request(app).get("/api/openapi.json");
  expect(body.paths).toHaveProperty(["/api/categories", "get"]);
  expect(body.paths).toHaveProperty(["/api/brands", "get"]);
});
