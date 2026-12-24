import mongoose, { model, Schema } from "mongoose";

/**
 * The free tiers the dashboard watches, with the app's own count of each. Limits are the free
 * plans' (PRD, Requests and auto-processing, for QStash's).
 */
export const SERVICES = {
  pusher: { name: "Pusher messages", limit: 200_000, period: "day" },
  qstash: { name: "QStash messages", limit: 1_000, period: "day" },
  email: { name: "Gmail sends", limit: 500, period: "day" },
  deepl: { name: "DeepL characters", limit: 500_000, period: "month" },
  // shortcut: counts bytes uploaded, never subtracts deleted blobs; read Blob's own usage API if
  // the demo ever deletes pictures in bulk.
  blob: { name: "Vercel Blob", limit: 1024 ** 3, period: "total" },
} as const;
export type Service = keyof typeof SERVICES;
type Period = "day" | "month" | "total";

const ATLAS_FREE_BYTES = 512 * 1024 ** 2;

const Usage = model(
  "Usage",
  new Schema({ _id: String, n: { type: Number, default: 0 } }, { versionKey: false }),
);

/** The counter's id for today (UTC day or month), e.g. "qstash:2026-12-23". */
const keyOf = (service: Service, now = new Date()) => {
  const { period } = SERVICES[service];
  const date = now.toISOString();
  return `${service}:${period === "day" ? date.slice(0, 10) : period === "month" ? date.slice(0, 7) : "all"}`;
};

/** Adds to today's count. Never throws and is not awaited by callers: a lost count is harmless. */
export function countUsage(service: Service, n = 1) {
  Usage.updateOne({ _id: keyOf(service) }, { $inc: { n } }, { upsert: true }).catch((err) =>
    console.error(`[usage] ${service} not counted`, err),
  );
}

/** Each service's count against its free tier, and MongoDB's size against Atlas's 512 MB. */
export async function usageToday() {
  const services = Object.keys(SERVICES) as Service[];
  const [counts, stats] = await Promise.all([
    Usage.find({ _id: { $in: services.map((s) => keyOf(s)) } }).lean(),
    mongoose.connection.db!.stats(),
  ]);
  const used = new Map(counts.map((c) => [c._id, c.n]));
  const row = (key: string, name: string, n: number, limit: number, period: Period) => ({
    key,
    name,
    used: n,
    limit,
    period,
    percent: Math.round((n / limit) * 100),
  });
  return [
    ...services.map((s) => {
      const { name, limit, period } = SERVICES[s];
      return row(s, name, used.get(keyOf(s)) ?? 0, limit, period);
    }),
    row(
      "mongodb",
      "MongoDB Atlas",
      Number(stats.dataSize) + Number(stats.indexSize),
      ATLAS_FREE_BYTES,
      "total",
    ),
  ];
}
