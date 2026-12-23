import { expect, test } from "vitest";
import { centsToDollars, dollarsToCents } from "./dollars";

test("reads typed amounts in any digits", () => {
  expect(dollarsToCents("250")).toBe(25000);
  expect(dollarsToCents("248.5")).toBe(24850);
  expect(dollarsToCents("$1,000.99")).toBe(100099);
  expect(dollarsToCents("۲۵۰")).toBe(25000);
  expect(dollarsToCents("٢٤٨٫٥٠")).toBe(24850);
});

test("refuses what is not an amount", () => {
  for (const text of ["", "abc", "-5", "1.234", "1.2.3"]) expect(dollarsToCents(text)).toBeNull();
});

test("writes cents back for the field", () => {
  expect(centsToDollars(25000)).toBe("250");
  expect(centsToDollars(24850)).toBe("248.50");
});
