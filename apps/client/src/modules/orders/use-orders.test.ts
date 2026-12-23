import { describe, expect, it } from "vitest";
import { canCancel, canReturn, orderGroup, type OrderPackage } from "./use-orders";

const pkg = (status: OrderPackage["status"], deliveredAt?: string) =>
  ({ status, deliveredAt }) as OrderPackage;

describe("orderGroup", () => {
  it("puts each status under one chip; an open return request counts as Returned", () => {
    expect((["paid", "checking", "sending", "partly_delivered"] as const).map(orderGroup)).toEqual([
      "way",
      "way",
      "way",
      "way",
    ]);
    expect(orderGroup("delivered")).toBe("done");
    expect(orderGroup("return_requested")).toBe("ret");
    expect(orderGroup("returned")).toBe("ret");
    expect(orderGroup("cancelled")).toBe("can");
  });
});

describe("cancel and return", () => {
  it("cancels only while Paid or Checking", () => {
    expect(canCancel(pkg("paid"))).toBe(true);
    expect(canCancel(pkg("checking"))).toBe(true);
    expect(canCancel(pkg("sending"))).toBe(false);
  });

  it("returns only a delivered package, within 7 days of delivery", () => {
    const now = Date.parse("2026-12-21T12:00:00Z");
    expect(canReturn(pkg("delivered", "2026-12-14T12:00:00Z"), now)).toBe(true);
    expect(canReturn(pkg("delivered", "2026-12-14T11:59:00Z"), now)).toBe(false);
    expect(canReturn(pkg("sending"), now)).toBe(false);
    expect(canReturn(pkg("return_requested", "2026-12-20T12:00:00Z"), now)).toBe(false);
  });
});
