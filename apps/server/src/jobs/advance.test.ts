import { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { env } from "../lib/env.js";
import { jobUrl, qstash } from "../lib/qstash.js";
import { Order, Package, type PackageStatus } from "../modules/orders/order.model.js";
import { Settings } from "../modules/settings/settings.model.js";
import { useTestDb } from "../test/db.js";
import { qstashSignature, sendJob } from "../test/qstash.js";
import { scheduleNext } from "./advance.js";

useTestDb();
const app = createApp();
const published = vi.mocked(qstash!.publishJSON);
const PATH = "/internal/jobs/advance";

let n = 0;
async function aPackage(status: PackageStatus = "paid") {
  const user = new Types.ObjectId();
  const order = await Order.create({
    number: `SA-${20000 + ++n}`,
    user,
    itemsTotalCents: 89900,
    shippingCents: 0,
    totalCents: 89900,
    walletCents: 89900,
    cardCents: 0,
  });
  const pkg = await Package.create({
    order: order._id,
    user,
    store: new Types.ObjectId(),
    items: [
      { offer: new Types.ObjectId(), title: "iPhone 16 Pro", priceCents: 89900, quantity: 1 },
    ],
    itemsTotalCents: 89900,
    shippingCents: 0,
    discountShareCents: 0,
    commissionPercent: 5,
    commissionCents: 4495,
    status,
    history: [{ status, at: new Date() }],
  });
  return String(pkg._id);
}
const job = (id: string, from = "paid", to = "checking") => ({ kind: "package", id, from, to });
const autoProcessing = (on: boolean, seconds = 10) =>
  Settings.updateOne(
    { _id: "settings" },
    { autoProcessing: on, autoProcessingSeconds: seconds },
    { upsert: true },
  );

beforeEach(async () => {
  published.mockClear();
  await Promise.all([Package.deleteMany({}), autoProcessing(true)]);
});

describe("POST /internal/jobs/advance: the signature", () => {
  it("refuses a call without QStash's signature", async () => {
    const id = await aPackage();
    const res = await sendJob(app, PATH, job(id), "");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("bad_signature");
    expect((await Package.findById(id))!.status).toBe("paid");
  });

  it("refuses a wrong key, another URL and a changed body", async () => {
    const id = await aPackage();
    const raw = JSON.stringify(job(id));
    const wrongKey = qstashSignature(jobUrl(PATH), raw, "sig_someone_else");
    const otherUrl = qstashSignature(jobUrl("/internal/jobs/other"), raw);
    const otherBody = qstashSignature(jobUrl(PATH), JSON.stringify(job(id, "checking", "sending")));
    for (const signature of [wrongKey, otherUrl, otherBody]) {
      expect((await sendJob(app, PATH, job(id), signature)).status).toBe(401);
    }
    expect(published).not.toHaveBeenCalled();
  });

  it("accepts the next signing key, for after a key rotation", async () => {
    const id = await aPackage();
    const raw = JSON.stringify(job(id));
    const res = await sendJob(
      app,
      PATH,
      job(id),
      qstashSignature(jobUrl(PATH), raw, env.QSTASH_NEXT_SIGNING_KEY),
    );
    expect(res.body).toEqual({ result: "moved" });
  });

  it("refuses a signed body that is not a valid step", async () => {
    const id = await aPackage();
    expect((await sendJob(app, PATH, job(id, "paid", "delivered"))).status).toBe(400);
    expect((await sendJob(app, PATH, { ...job(id), kind: "planet" })).status).toBe(400);
    expect((await sendJob(app, PATH, job("not-an-id"))).status).toBe(400);
  });
});

describe("POST /internal/jobs/advance: one step", () => {
  it("moves the item one step, writes history and schedules the next X seconds ahead", async () => {
    await autoProcessing(true, 25);
    const id = await aPackage();
    const res = await sendJob(app, PATH, job(id));
    expect(res.body).toEqual({ result: "moved" });
    const pkg = (await Package.findById(id))!;
    expect(pkg.status).toBe("checking");
    expect(pkg.history.map((h) => h.status)).toEqual(["paid", "checking"]);
    expect(published).toHaveBeenCalledExactlyOnceWith({
      url: jobUrl(PATH),
      body: job(id, "checking", "sending"),
      delay: 25,
      deduplicationId: `package-${id}-sending`,
    });
  });

  it("does nothing while auto-processing is off", async () => {
    await autoProcessing(false);
    const id = await aPackage();
    expect((await sendJob(app, PATH, job(id))).body).toEqual({ result: "off" });
    expect((await Package.findById(id))!.status).toBe("paid");
    expect(published).not.toHaveBeenCalled();
  });

  it("does nothing once the item has left the expected state", async () => {
    const id = await aPackage("cancelled");
    expect((await sendJob(app, PATH, job(id))).body).toEqual({ result: "stale" });
    expect((await Package.findById(id))!.history).toHaveLength(1);
    expect(published).not.toHaveBeenCalled();
  });

  it("never applies a repeated message twice, and only re-schedules the next step under the same key", async () => {
    const id = await aPackage();
    await sendJob(app, PATH, job(id));
    expect((await sendJob(app, PATH, job(id))).body).toEqual({ result: "repeat" });
    const pkg = (await Package.findById(id))!;
    expect(pkg.status).toBe("checking");
    expect(pkg.history).toHaveLength(2);
    const keys = published.mock.calls.map(([m]) => m.deduplicationId);
    expect(keys).toEqual([`package-${id}-sending`, `package-${id}-sending`]);
  });

  it("schedules nothing after the last step", async () => {
    const id = await aPackage("sending");
    expect((await sendJob(app, PATH, job(id, "sending", "delivered"))).body).toEqual({
      result: "moved",
    });
    expect((await Package.findById(id))!.status).toBe("delivered");
    expect(published).not.toHaveBeenCalled();
  });

  it("fails while QStash refuses the next step, so QStash retries it", async () => {
    const id = await aPackage();
    published.mockRejectedValueOnce(new Error("quota"));
    expect((await sendJob(app, PATH, job(id))).status).toBe(500);
    // The retry finds the step done and schedules the next one
    expect((await sendJob(app, PATH, job(id))).body).toEqual({ result: "repeat" });
    expect(published).toHaveBeenCalledTimes(2);
  });

  it("refuses a body that is not JSON", async () => {
    const res = await request(app)
      .post(PATH)
      .set("Content-Type", "application/json")
      .set("Upstash-Signature", qstashSignature(jobUrl(PATH), "{"))
      .send("{");
    expect(res.status).toBe(400);
  });
});

describe("scheduleNext", () => {
  it("schedules nothing while auto-processing is off", async () => {
    await autoProcessing(false);
    await scheduleNext("package", await aPackage(), "paid");
    expect(published).not.toHaveBeenCalled();
  });
});
