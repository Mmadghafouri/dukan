import { expect, test } from "vitest";
import type { components } from "@/lib/api-types";
import { compareRows } from "./rows";

type Product = components["schemas"]["Product"];

const offer = (store: string, priceCents: number, stock = 3) => ({
  id: `${store}-${priceCents}`,
  best: false,
  priceCents,
  stock,
  handlingDays: 1,
  warrantyMonths: 12,
  photos: [],
  store: { slug: store, name: store, rating: 4.5, happyPercent: 90 },
});

const product = (
  slug: string,
  extra: { newPrices?: number[]; usedPrices?: number[]; rating?: number; specs?: Product["specs"] },
): Product =>
  ({
    slug,
    title: slug,
    images: [],
    brand: { slug: "b", name: "B" },
    categories: [],
    productType: "phone",
    rating: extra.rating ?? 0,
    ratingCount: extra.rating ? 10 : 0,
    soldCount: 0,
    axes: [],
    variants: [
      {
        id: `${slug}-v`,
        axes: {},
        new: (extra.newPrices ?? []).map((p, i) => offer(`s${i}`, p)),
        used: (extra.usedPrices ?? []).map((p, i) => offer(`u${i}`, p)),
      },
    ],
    specs: extra.specs ?? [],
    similar: [],
  }) as unknown as Product;

const weight = (value: number) => ({ key: "weight", label: "Weight", value, unit: "g" });
const chip = (value: string) => ({ key: "chip", label: "Chip", value });

test("marks the lowest prices and the best rating, and counts each store once", () => {
  const { price } = compareRows([
    product("a", { newPrices: [899, 909], usedPrices: [640], rating: 4.7 }),
    product("b", { newPrices: [259], rating: 4.1 }),
  ]);
  const [newFrom, usedFrom, sellers, rating] = price;
  expect(newFrom!.values).toEqual([
    { kind: "price", cents: 899 },
    { kind: "price", cents: 259 },
  ]);
  expect([...newFrom!.best]).toEqual([1]);
  // Only one used price listed: nothing to beat
  expect(usedFrom!.values[1]).toBeUndefined();
  expect(usedFrom!.best.size).toBe(0);
  expect(sellers!.values).toEqual([
    { kind: "count", value: 3 },
    { kind: "count", value: 1 },
  ]);
  expect([...rating!.best]).toEqual([0]);
});

test("lists every spec once, in first-seen order, and knows which rows match", () => {
  const { specs } = compareRows([
    product("a", { specs: [chip("A18"), weight(170)] }),
    product("b", { specs: [weight(170)] }),
  ]);
  expect(specs.map((r) => r.label)).toEqual(["Chip", "Weight"]);
  expect(specs[0]!.values[1]).toBeUndefined();
  expect(specs[0]!.same).toBe(false);
  expect(specs[1]!.same).toBe(true);
  // Specs carry no "better" direction, so none is marked
  expect(specs[1]!.best.size).toBe(0);
});

test("a sold-out offer doesn't count as a price", () => {
  const sold = product("a", { newPrices: [100] });
  sold.variants[0]!.new[0]!.stock = 0;
  const { price } = compareRows([sold, product("b", { newPrices: [200] })]);
  expect(price[0]!.values[0]).toBeUndefined();
});
