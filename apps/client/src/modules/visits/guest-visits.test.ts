import { beforeEach, describe, expect, it } from "vitest";
import { readGuestVisits, withVisit, writeGuestVisits } from "./guest-visits";

describe("guest visits", () => {
  beforeEach(() => localStorage.clear());

  it("moves a product seen again to the top and keeps 50", () => {
    let visits = Array.from({ length: 50 }, (_, i) => ({
      product: `p${i}`,
      viewedAt: new Date().toISOString(),
    }));
    visits = withVisit(visits, "p7");
    expect(visits[0]!.product).toBe("p7");
    expect(visits.filter((v) => v.product === "p7")).toHaveLength(1);
    expect(withVisit(visits, "new")).toHaveLength(50);
  });

  it("drops visits older than 30 days and anything unreadable", () => {
    const now = Date.parse("2026-12-23T12:00:00Z");
    localStorage.setItem(
      "dukan-visits",
      JSON.stringify([
        { product: "fresh", viewedAt: "2026-12-20T12:00:00Z" },
        { product: "old", viewedAt: "2026-11-01T12:00:00Z" },
        { product: 3, viewedAt: "x" },
      ]),
    );
    expect(readGuestVisits(now).map((v) => v.product)).toEqual(["fresh"]);
    localStorage.setItem("dukan-visits", "{not json");
    expect(readGuestVisits(now)).toEqual([]);
  });

  it("removes the key when empty", () => {
    writeGuestVisits(withVisit([], "a"));
    writeGuestVisits([]);
    expect(localStorage.getItem("dukan-visits")).toBeNull();
  });
});
