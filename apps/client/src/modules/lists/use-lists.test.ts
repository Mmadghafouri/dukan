import { expect, test } from "vitest";
import { toggled } from "./use-lists";

const list = { id: "l", name: "Favorites", isDefault: true, count: 2, products: ["a", "b"] };

test("adding puts the product first once; taking it out drops it", () => {
  expect(toggled(list, "c", true)).toMatchObject({ products: ["c", "a", "b"], count: 3 });
  expect(toggled(list, "b", true)).toMatchObject({ products: ["b", "a"], count: 2 });
  expect(toggled(list, "a", false)).toMatchObject({ products: ["b"], count: 1 });
});
