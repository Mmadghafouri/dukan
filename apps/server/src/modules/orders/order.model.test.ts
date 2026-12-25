import { describe, expect, it } from "vitest";
import { useTestDb } from "../../test/db.js";
import { Package } from "./order.model.js";

useTestDb();

describe("Package indexes", () => {
  it("has an index for each package query the routes and jobs run", async () => {
    const keys = (await Package.listIndexes()).map((i) => i.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        { order: 1 },
        { user: 1, deliveredAt: -1 },
        { store: 1, createdAt: -1 },
        { status: 1, earningAvailableAt: 1 },
        { "returnRequest.status": 1 },
      ]),
    );
  });
});
