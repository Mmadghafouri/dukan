import { MongoMemoryServer } from "mongodb-memory-server";

/**
 * Downloads the MongoDB binary once, before the test files start their own servers in parallel:
 * on a fresh CI cache they raced for the download lock and one failed.
 */
export default async function downloadMongo() {
  await (await MongoMemoryServer.create()).stop();
}
