import { setTimeout as sleep } from "node:timers/promises";
import mongoose from "mongoose";
import { connectDb } from "../lib/db.js";
import { env } from "../lib/env.js";
import { Product } from "../modules/catalog/product.model.js";
import { productIndex, SEARCH_INDEX, storeIndex } from "../modules/search/search.pipeline.js";
import { Store } from "../modules/stores/store.model.js";

// Creates the Atlas Search indexes, or updates them to the definitions in the code.
const INDEXES = [
  { model: Product, definition: productIndex },
  { model: Store, definition: storeIndex },
];
const TIMEOUT_MS = 5 * 60 * 1000;

await connectDb(env.MONGODB_URI);
try {
  for (const { model, definition } of INDEXES) {
    const { collection } = model;
    const find = async () => (await collection.listSearchIndexes(SEARCH_INDEX).toArray())[0];
    if (await find()) await collection.updateSearchIndex(SEARCH_INDEX, definition);
    else await collection.createSearchIndex({ name: SEARCH_INDEX, definition });

    const deadline = Date.now() + TIMEOUT_MS;
    for (;;) {
      const status = ((await find()) as { status?: string } | undefined)?.status;
      if (status === "READY") break;
      if (status === "FAILED" || Date.now() > deadline) {
        throw new Error(`The search index on ${collection.name} is ${status ?? "missing"}`);
      }
      await sleep(3000);
    }
    console.log(`Search index ready: ${collection.name}`);
  }
} finally {
  await mongoose.disconnect();
}
