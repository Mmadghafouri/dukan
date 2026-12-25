import type { ClientSession, MongooseQueryMiddleware, Query, Schema } from "mongoose";

// Goes up on every write to a model the catalog read uses; a cached read under an older value is
// thrown away. Per server instance: another instance notices only when its copy expires.
let version = 0;
export const catalogVersion = () => version;

function changed(session?: ClientSession | null) {
  version++;
  // Until a transaction commits, a new read still sees the old data: count it again once it ends.
  session?.once("ended", () => version++);
}

const QUERY_WRITES: MongooseQueryMiddleware[] = [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "findOneAndDelete",
  "findOneAndReplace",
  "replaceOne",
  "deleteOne",
  "deleteMany",
];

/** A product page visit: it changes nothing a visitor sees soon, so it keeps the cache. */
function onlyCountsAView(update: unknown) {
  const { $inc, ...rest } = (update ?? {}) as Record<string, unknown>;
  return (
    Object.keys(rest).length === 0 &&
    !!$inc &&
    Object.keys($inc as object).every((key) => key === "viewCount")
  );
}

/**
 * Schema plugin for every model the catalog read uses: any write through Mongoose makes the next
 * read fresh. Apply it before `model()`, or Mongoose ignores its hooks.
 */
export function clearsCatalog(schema: Schema) {
  schema.post("save", function () {
    changed(this.$session());
  });
  schema.post("deleteOne", { document: true, query: false }, function () {
    changed(this.$session());
  });
  schema.post<Query<unknown, unknown>>(QUERY_WRITES, function () {
    if (onlyCountsAView(this.getUpdate())) return;
    changed(this.getOptions().session);
  });
  schema.post("insertMany", () => changed());
  schema.post("bulkWrite", () => changed());
}
