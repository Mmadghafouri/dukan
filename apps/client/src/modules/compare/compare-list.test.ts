import { beforeEach, expect, test } from "vitest";
import {
  COMPARE_KEY,
  readCompare,
  withItem,
  without,
  writeCompare,
  type CompareItem,
} from "./compare-list";

const phone = (slug: string): CompareItem => ({ slug, title: slug, type: "phone" });

beforeEach(() => localStorage.clear());

test("adds products of one type, once each, up to 4", () => {
  let items: CompareItem[] = [];
  for (const slug of ["a", "b", "a", "c", "d"]) items = withItem(items, phone(slug)).items;
  expect(items.map((i) => i.slug)).toEqual(["a", "b", "c", "d"]);

  const full = withItem(items, phone("e"));
  expect(full.problem).toBe("full");
  expect(full.items).toBe(items);
});

test("refuses a product of another type and keeps the list", () => {
  const items = [phone("a")];
  const laptop = { slug: "z", title: "z", type: "laptop" };
  expect(withItem(items, laptop)).toEqual({ items, problem: "other_type" });
});

test("removes a product", () => {
  expect(without([phone("a"), phone("b")], "a")).toEqual([phone("b")]);
});

test("saves to local storage, clears the key when empty, and drops what it can't read", () => {
  writeCompare([phone("a")]);
  expect(readCompare()).toEqual([phone("a")]);
  writeCompare([]);
  expect(localStorage.getItem(COMPARE_KEY)).toBeNull();

  localStorage.setItem(COMPARE_KEY, JSON.stringify([phone("a"), { slug: 1 }, "x"]));
  expect(readCompare()).toEqual([phone("a")]);
  localStorage.setItem(COMPARE_KEY, "not json");
  expect(readCompare()).toEqual([]);
});
