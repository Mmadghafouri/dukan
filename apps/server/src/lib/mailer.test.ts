import { describe, expect, it } from "vitest";
import { isReserved } from "./mailer.js";

describe("isReserved", () => {
  it("spots the domains nobody can receive mail at", () => {
    expect(isReserved("checkout-1@example.com")).toBe(true);
    expect(isReserved("a@EXAMPLE.org")).toBe(true);
    expect(isReserved("a@shop.test")).toBe(true);
    expect(isReserved("a@dukan.example")).toBe(true);
    expect(isReserved("a@gmail.com")).toBe(false);
    expect(isReserved("a@notexample.com")).toBe(false);
  });
});
