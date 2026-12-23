import { afterEach, expect, test } from "vitest";
import {
  addGuestLine,
  patchGuestLine,
  readGuestCart,
  removeGuestLine,
  writeGuestCart,
} from "./guest-cart";

const nova = { id: "a".repeat(24), priceCents: 89900, stock: 4 };

afterEach(() => localStorage.clear());

test("adds to an offer's line, capped by stock, and brings it back from Saved for later", () => {
  let lines = addGuestLine([], nova, 3);
  expect(lines).toEqual([
    { offerId: nova.id, quantity: 3, seenPriceCents: 89900, savedForLater: false },
  ]);
  lines = patchGuestLine(lines, nova.id, { savedForLater: true });
  lines = addGuestLine(lines, { ...nova, priceCents: 85000 }, 3);
  expect(lines).toEqual([
    { offerId: nova.id, quantity: 4, seenPriceCents: 85000, savedForLater: false },
  ]);
});

test("refuses a 51st line", () => {
  const full = Array.from({ length: 50 }, (_, i) => ({
    offerId: String(i),
    quantity: 1,
    seenPriceCents: 100,
    savedForLater: false,
  }));
  expect(() => addGuestLine(full, nova, 1)).toThrow("cart_full");
});

test("keeps lines in local storage and skips anything malformed", () => {
  writeGuestCart(addGuestLine([], nova, 1));
  expect(readGuestCart()).toHaveLength(1);
  const bad = { offerId: "not-an-id", quantity: 1, seenPriceCents: 1, savedForLater: false };
  localStorage.setItem("dukan-cart", JSON.stringify([{ offerId: 1 }, bad, ...readGuestCart()]));
  expect(readGuestCart()).toHaveLength(1);
  localStorage.setItem("dukan-cart", "{not json");
  expect(readGuestCart()).toEqual([]);
  writeGuestCart(removeGuestLine(addGuestLine([], nova, 1), nova.id));
  expect(localStorage.getItem("dukan-cart")).toBeNull();
});
