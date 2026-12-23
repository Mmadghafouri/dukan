import { expect, test } from "vitest";
import { defaultMethod, splitPayment } from "./split";

// Sara's order: $1,096.99 with $498.50 in the wallet
const TOTAL = 109699;
const BALANCE = 49850;

test("picks the wallet alone only when it covers the order", () => {
  expect(defaultMethod(TOTAL, BALANCE)).toBe("split");
  expect(defaultMethod(TOTAL, TOTAL)).toBe("wallet");
  expect(defaultMethod(TOTAL, 0)).toBe("card");
});

test("pays $250 from the wallet and $846.99 by card", () => {
  expect(splitPayment("split", TOTAL, BALANCE, "250")).toEqual({
    walletCents: 25000,
    cardCents: 84699,
  });
  expect(splitPayment("split", TOTAL, BALANCE, "498.50").cardCents).toBe(59849);
});

test("card and wallet alone take the whole total", () => {
  expect(splitPayment("card", TOTAL, BALANCE, "")).toEqual({ walletCents: 0, cardCents: TOTAL });
  expect(splitPayment("wallet", 9000, BALANCE, "")).toEqual({ walletCents: 9000, cardCents: 0 });
});

test("refuses a wallet part that is empty, above the balance, or leaves under $0.50", () => {
  expect(splitPayment("split", TOTAL, BALANCE, "").problem).toBe("amount");
  expect(splitPayment("split", TOTAL, BALANCE, "0").problem).toBe("amount");
  expect(splitPayment("split", TOTAL, BALANCE, "500").problem).toBe("tooMuch");
  expect(splitPayment("split", 10000, 20000, "99.80").problem).toBe("cardMinimum");
  expect(splitPayment("split", 10000, 20000, "100").problem).toBeUndefined();
});
