import { expect, it } from "vitest";
import { useTestDb } from "../../test/db.js";
import { loadCatalog } from "./product-list.js";

useTestDb();

it("shares a catalog read that is on its way, and reads fresh after it ends", async () => {
  const first = loadCatalog();
  expect(loadCatalog()).toBe(first);
  await first;
  const next = loadCatalog();
  expect(next).not.toBe(first);
  await next;
});
