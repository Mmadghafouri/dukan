import { expect, test, vi } from "vitest";
import { applyAction, type CartLine, type CartView } from "./use-cart";

// use-cart imports the API client and toasts; only the pure function is tested here
vi.mock("@/lib/api", () => ({ api: {} }));
vi.mock("@/ui/toaster", () => ({ notify: {} }));

const line = (offerId: string, storeName: string, quantity = 1): CartLine => ({
  offerId,
  productSlug: offerId,
  title: offerId,
  storeName,
  options: [],
  condition: "new",
  priceCents: 1000,
  stock: 5,
  handlingDays: 1,
  quantity,
  available: true,
  stockShort: false,
});
const pkg = (name: string, items: CartLine[]) => ({
  store: { slug: name, name, rating: 4 },
  items,
  itemsTotalCents: 0,
  shippingCents: 0,
  totalCents: 0,
});
const cart: CartView = {
  packages: [
    pkg("TechHaus", [line("nova", "TechHaus")]),
    pkg("Mobile Hub", [line("bulb", "Mobile Hub")]),
  ],
  saved: [line("buds", "TechHaus")],
  count: 2,
  itemsTotalCents: 2000,
  shippingCents: 0,
  totalCents: 2000,
  freeShippingFromCents: 5000,
};

test("two presses of + build on each other", () => {
  const once = applyAction(cart, {
    kind: "quantity",
    line: cart.packages[0]!.items[0]!,
    quantity: 2,
  });
  const twice = applyAction(once, {
    kind: "quantity",
    line: once.packages[0]!.items[0]!,
    quantity: 3,
  });
  expect(twice.packages[0]!.items[0]!.quantity).toBe(3);
  expect(twice.count).toBe(4);
});

test("remove and save for later empty a package, which then goes", () => {
  const removed = applyAction(cart, { kind: "remove", offerId: "bulb" });
  expect(removed.packages.map((p) => p.store.name)).toEqual(["TechHaus"]);
  const saved = applyAction(cart, {
    kind: "save",
    line: cart.packages[0]!.items[0]!,
    savedForLater: true,
  });
  expect(saved.packages).toHaveLength(1);
  expect(saved.saved.map((l) => l.offerId)).toEqual(["buds", "nova"]);
  expect(saved.count).toBe(1);
});

test("moves back to its seller's package, and waits for the server when there is none", () => {
  const back = applyAction(cart, { kind: "save", line: cart.saved[0]!, savedForLater: false });
  expect(back.packages[0]!.items.map((l) => l.offerId)).toEqual(["nova", "buds"]);
  expect(back.saved).toEqual([]);
  const stranger = { ...cart.saved[0]!, storeName: "SecondLife" };
  expect(applyAction(cart, { kind: "save", line: stranger, savedForLater: false })).toBe(cart);
});

test("leaves a sold-out line out of the count, as the server does", () => {
  const soldOut = { ...line("nova", "TechHaus", 2), available: false };
  const shown = applyAction(
    { ...cart, packages: [pkg("TechHaus", [soldOut, line("case", "TechHaus")])] },
    { kind: "quantity", line: line("case", "TechHaus"), quantity: 3 },
  );
  expect(shown.count).toBe(3);
});
