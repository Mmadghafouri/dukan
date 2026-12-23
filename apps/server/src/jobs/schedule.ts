import { env } from "../lib/env.js";
import { jobUrl, qstash } from "../lib/qstash.js";

// `pnpm --filter server jobs:schedule`: creates the QStash schedules for this .env's SERVER_URL,
// or updates them (a fixed id overwrites). Run once per environment. Cron times are UTC.
const SCHEDULES = [
  { scheduleId: "demo-reset", path: "/internal/jobs/demo-reset", cron: "0 3 * * *" },
  { scheduleId: "release-earnings", path: "/internal/jobs/release-earnings", cron: "0 * * * *" },
];

// Schedules belong to the real QStash and a public server: the local QStash server forgets them
// when this script ends, and QStash cannot call localhost.
if (!qstash || env.QSTASH_DEV || /localhost|127\.0\.0\.1/.test(env.SERVER_URL)) {
  console.error(
    "jobs:schedule is for a deployed server: set QSTASH_TOKEN, leave QSTASH_DEV unset and set SERVER_URL to the server's public address. Nothing was scheduled.",
  );
  process.exit(1);
}
for (const { scheduleId, path, cron } of SCHEDULES) {
  await qstash.schedules.create({ scheduleId, destination: jobUrl(path), cron });
  console.log(`${scheduleId}: ${cron} UTC → ${jobUrl(path)}`);
}
