import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { useTestDb } from "../../test/db.js";
import { Brand } from "./brand.model.js";
import { Category, categoryTree } from "./category.model.js";
import { Product, PRODUCT_STATUSES } from "./product.model.js";
import { ProductType, visibleFields } from "./product-type.model.js";
import { Variant } from "./variant.model.js";

useTestDb();

const id = () => new Types.ObjectId();
const duplicate = { code: 11000 };

describe("product types", () => {
  const field = (key: string, removed = false) => ({
    key,
    label: { en: key },
    kind: "text" as const,
    removed,
  });

  it("hides a removed field and keeps its data", async () => {
    await ProductType.create({ name: "Phone", fields: [field("chip"), field("display", true)] });
    const type = await ProductType.findOne({ name: "Phone" }).orFail();
    expect(visibleFields(type).map((f) => f.key)).toEqual(["chip"]);
    expect(type.fields).toHaveLength(2);
  });

  it("refuses two fields with the same key", async () => {
    await expect(
      ProductType.create({ name: "Twice", fields: [field("chip"), field("chip")] }),
    ).rejects.toThrow("same key");
  });
});

describe("categories", () => {
  it("nests children under their parent", async () => {
    const add = (slug: string, parent?: Types.ObjectId) =>
      Category.create({ name: { en: slug }, slug, parent, productType: id() });
    const electronics = await add("electronics");
    await add("fashion");
    const phones = await add("phones", electronics._id);
    await add("laptops", electronics._id);
    await add("foldables", phones._id);

    const slugs = (nodes: Awaited<ReturnType<typeof categoryTree>>): unknown[] =>
      nodes.map((n) => [n.category.slug, ...slugs(n.children)]);
    expect(slugs(await categoryTree())).toEqual([
      ["electronics", ["phones", ["foldables"]], ["laptops"]],
      ["fashion"],
    ]);
  });

  it("needs the name in the language it was written in", async () => {
    const category = { slug: "x", productType: id() };
    await expect(
      Category.create({ ...category, name: { en: "Phones", source: "fa" } }),
    ).rejects.toThrow("name.fa");
    await Category.create({ ...category, name: { fa: "گوشی", source: "fa" } });
  });
});

describe("brands", () => {
  it("refuses a second brand with the same slug", async () => {
    await Brand.create({ name: "Nova", slug: "apple" });
    await expect(Brand.create({ name: "NOVA", slug: "apple" })).rejects.toMatchObject(duplicate);
  });
});

describe("products and variants", () => {
  const product = (slug: string, status?: string) =>
    new Product({
      title: { en: slug },
      slug,
      brand: id(),
      category: id(),
      createdBy: id(),
      ...(status && { status }),
    });

  it("starts as a draft and accepts only the six statuses", async () => {
    expect(product("a").status).toBe("draft");
    for (const status of PRODUCT_STATUSES) await product(status, status).validate();
    await expect(product("b", "deleted").validate()).rejects.toThrow("status");
  });

  it("refuses the same axis values twice on one product, in any order", async () => {
    const phone = id();
    await Variant.create({
      product: phone,
      axes: { storage: "256gb", colour: "graphite" },
      sku: "1",
    });
    await expect(
      Variant.create({ product: phone, axes: { colour: "graphite", storage: "256gb" }, sku: "2" }),
    ).rejects.toMatchObject(duplicate);
    await Variant.create({
      product: phone,
      axes: { storage: "512gb", colour: "graphite" },
      sku: "3",
    });
    await Variant.create({
      product: id(),
      axes: { storage: "256gb", colour: "graphite" },
      sku: "4",
    });
  });

  it("allows one variant on a product with nothing to pick", async () => {
    const bulb = id();
    await Variant.create({ product: bulb, sku: "5" });
    await expect(Variant.create({ product: bulb, sku: "6" })).rejects.toMatchObject(duplicate);
  });
});
