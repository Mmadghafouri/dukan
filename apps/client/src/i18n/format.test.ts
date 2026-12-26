import { expect, test } from "vitest";
import { formatAgo, formatMonth, formatPrice } from "./format";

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

test("says how long ago, in hours under a day, with native digits", () => {
  const now = Date.parse("2026-12-26T12:00:00.000Z");
  expect(formatAgo("2026-12-26T10:00:00.000Z", "en", now)).toBe("2 hr. ago");
  expect(formatAgo("2026-12-14T12:00:00.000Z", "en", now)).toBe("12 days ago");
  expect(formatAgo("2026-12-26T10:00:00.000Z", "fa", now)).toMatch(/۲/);
});
