import { jobUrl, qstash } from "../lib/qstash.js";

// `pnpm --filter server jobs:schedule`: creates the QStash schedules for this .env's SERVER_URL,
// or updates them (a fixed id overwrites). Run once per environment. Cron times are UTC.
const SCHEDULES = [
  { scheduleId: "demo-reset", path: "/internal/jobs/demo-reset", cron: "0 3 * * *" },
  { scheduleId: "release-earnings", path: "/internal/jobs/release-earnings", cron: "0 * * * *" },
];

if (!qstash) {
  console.error("Set QSTASH_TOKEN (or QSTASH_DEV) in .env first.");
  process.exit(1);
}
for (const { scheduleId, path, cron } of SCHEDULES) {
  await qstash.schedules.create({ scheduleId, destination: jobUrl(path), cron });
  console.log(`${scheduleId}: ${cron} UTC → ${jobUrl(path)}`);
}
