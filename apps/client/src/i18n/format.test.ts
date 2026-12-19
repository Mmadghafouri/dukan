import { expect, test } from "vitest";
import { formatMonth, formatPrice } from "./format";

test("formats integer cents as US dollars, with native digits in Persian", () => {
  expect(formatPrice(109699, "en")).toBe("$1,096.99");
  expect(formatPrice(89900, "en")).toBe("$899");
  expect(formatPrice(89900, "ar")).not.toContain("US");
  // Persian digits; the exact separators and sign placement come from the browser's locale data
  expect(formatPrice(24850, "fa")).toMatch(/۲۴۸٫۵۰/);
});

test("writes a month before its year, in Persian too", () => {
  expect(formatMonth("2023-03-01T00:00:00.000Z", "en")).toBe("March 2023");
  expect(formatMonth("2023-03-01T00:00:00.000Z", "fa")).toBe("اسفند ۱۴۰۱");
});
