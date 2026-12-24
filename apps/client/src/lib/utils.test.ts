import { expect, test } from "vitest";
import { keepLatinEnd } from "./utils";

test("ties closing punctuation to a Latin name, and leaves other titles alone", () => {
  expect(keepLatinEnd("هدفون Marshall Monitor III A.N.C.")).toBe(
    "هدفون Marshall Monitor III A.N.C.\u200E",
  );
  expect(keepLatinEnd("هندزفری Beats Studio Buds +")).toBe("هندزفری Beats Studio Buds +\u200E");
  expect(keepLatinEnd("گوشی iPhone 16 Pro")).toBe("گوشی iPhone 16 Pro");
  expect(keepLatinEnd("لپ‌تاپ MacBook Air (M4)")).toBe("لپ‌تاپ MacBook Air (M4)\u200E");
  expect(keepLatinEnd("کرم مرطوب‌کننده.")).toBe("کرم مرطوب‌کننده.");
});
