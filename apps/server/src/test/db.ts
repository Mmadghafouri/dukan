import { MongoMemoryReplSet, MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll } from "vitest";
import { connectDb } from "../lib/db.js";
import { noticesSettled } from "../modules/notifications/notify.js";

/**
 * Gives the calling test file its own in-memory MongoDB, with every model's indexes built.
 * `replSet` starts a one-node replica set instead, which transactions need (money code).
 */
export function useTestDb({ replSet = false } = {}) {
  let mongo: MongoMemoryServer | MongoMemoryReplSet;
  beforeAll(async () => {
    mongo = replSet
      ? await MongoMemoryReplSet.create({ replSet: { count: 1 } })
      : await MongoMemoryServer.create();
    await connectDb(mongo.getUri());
    await mongoose.syncIndexes();
  });
  // A notice sent after its answer must not land in the next test
  afterEach(async () => {
    await noticesSettled();
  });
  afterAll(async () => {
    await noticesSettled();
    await mongoose.disconnect();
    await mongo.stop();
  });
}
