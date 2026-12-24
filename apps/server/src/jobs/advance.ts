import type { Types } from "mongoose";
import { z } from "zod";
import { jobUrl, qstash } from "../lib/qstash.js";
import { countUsage } from "../lib/usage.js";
import { notify, packageData } from "../modules/notifications/notify.js";
import type { Kind } from "../modules/notifications/notification.model.js";
import { Package, type PackageStatus } from "../modules/orders/order.model.js";
import { approveReturn, refundReturn, RETURN_DAYS } from "../modules/orders/return.js";
import { AdminRequest, approveAdminRequest } from "../modules/requests/admin-request.model.js";
import { approveSellerRequest, SellerRequest } from "../modules/requests/seller-request.model.js";
import { Product } from "../modules/catalog/product.model.js";
import { inLocale } from "../lib/translated.js";
import { loadSettings } from "../modules/settings/settings.model.js";
import { Store } from "../modules/stores/store.model.js";
import { payOut, Withdrawal } from "../modules/wallets/withdrawals.js";

type Item = {
  /** The states auto-processing walks through, in order. */
  steps: readonly string[];
  /**
   * Moves the item from one state to the next, writes a history entry and tells its owner, only
   * if it is still in `from`.
   */
  move(id: string, from: string, to: string, by?: Types.ObjectId): Promise<boolean>;
  state(id: string): Promise<string | undefined>;
  /** Every item waiting in a step that is not the last, for a restart. */
  waiting(): Promise<{ id: string; state: string }[]>;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const PACKAGE_NOTICES: Record<string, Kind> = {
  checking: "package_checking",
  sending: "package_sent",
  delivered: "package_delivered",
};

/** Every auto-processable item (PRD, Requests and auto-processing). Later subtasks add the rest. */
export const ITEMS = {
  package: {
    steps: ["paid", "checking", "sending", "delivered"],
    // `from` and `to` are steps: advanceBody only lets the next step through
    async move(id, from, to, by?: Types.ObjectId) {
      const at = new Date();
      // Delivered starts the 7-day return window; the earning stays pending until it closes.
      const delivered =
        to === "delivered"
          ? { deliveredAt: at, earningAvailableAt: new Date(at.getTime() + RETURN_DAYS * DAY_MS) }
          : {};
      const pkg = await Package.findOneAndUpdate(
        { _id: id, status: from as PackageStatus },
        { status: to, ...delivered, $push: { history: { status: to, at, by } } },
      );
      if (pkg) await notify(pkg.user, PACKAGE_NOTICES[to]!, await packageData(id));
      return !!pkg;
    },
    async state(id) {
      return (await Package.findById(id, { status: 1 }).lean())?.status;
    },
    async waiting() {
      const pkgs = await Package.find(
        { status: { $in: ["paid", "checking", "sending"] } },
        { status: 1 },
      ).lean();
      return pkgs.map((p) => ({ id: String(p._id), state: p.status }));
    },
  },
  return: {
    // The id is the package's.
    steps: ["pending", "approved", "refunded"],
    async move(id, _from, to) {
      if (to === "approved") {
        if (!(await approveReturn(id))) return false;
        const pkg = await Package.findById(id, { user: 1 }).orFail();
        await notify(pkg.user, "return_approved", await packageData(id));
        return true;
      }
      const refundCents = await refundReturn(id);
      if (refundCents === null) return false;
      const pkg = await Package.findById(id, { user: 1 }).orFail();
      await notify(pkg.user, "return_refunded", { ...(await packageData(id)), refundCents });
      return true;
    },
    async state(id) {
      return (await Package.findById(id, { returnRequest: 1 }).lean())?.returnRequest?.status;
    },
    async waiting() {
      const pkgs = await Package.find(
        { "returnRequest.status": { $in: ["pending", "approved"] } },
        { returnRequest: 1 },
      ).lean();
      return pkgs.map((p) => ({ id: String(p._id), state: p.returnRequest!.status }));
    },
  },
  seller_request: {
    steps: ["pending", "approved"],
    async move(id) {
      const request = await approveSellerRequest(id);
      if (request) await notify(request.user, "seller_approved", { store: request.name });
      return !!request;
    },
    async state(id) {
      return (await SellerRequest.findById(id, { status: 1 }).lean())?.status;
    },
    async waiting() {
      const requests = await SellerRequest.find({ status: "pending" }, { status: 1 }).lean();
      return requests.map((r) => ({ id: String(r._id), state: r.status }));
    },
  },
  admin_request: {
    steps: ["pending", "approved"],
    async move(id) {
      const request = await approveAdminRequest(id);
      if (request) await notify(request.user, "admin_approved", {});
      return !!request;
    },
    async state(id) {
      return (await AdminRequest.findById(id, { status: 1 }).lean())?.status;
    },
    async waiting() {
      const requests = await AdminRequest.find({ status: "pending" }, { status: 1 }).lean();
      return requests.map((r) => ({ id: String(r._id), state: r.status }));
    },
  },
  // A seller's new product. Auto-approval skips the duplicate check (PRD, Avoiding duplicates).
  product: {
    steps: ["pending", "live"],
    async move(id) {
      const product = await Product.findOneAndUpdate(
        { _id: id, status: "pending" },
        { status: "live" },
        { returnDocument: "after" },
      );
      if (product) {
        await notify(product.createdBy, "product_live", {
          product: product.slug,
          item: inLocale(product.title, product.title.source ?? "en"),
        });
      }
      return !!product;
    },
    async state(id) {
      return (await Product.findById(id, { status: 1 }).lean())?.status;
    },
    async waiting() {
      const products = await Product.find({ status: "pending" }, { status: 1 }).lean();
      return products.map((p) => ({ id: String(p._id), state: p.status }));
    },
  },
  withdrawal: {
    steps: ["pending", "paid_out"],
    async move(id) {
      const withdrawal = await payOut(id);
      const store = withdrawal && (await Store.findById(withdrawal.store, { owner: 1 }).lean());
      if (store?.owner) {
        await notify(store.owner, "withdrawal_paid", { amountCents: withdrawal!.amountCents });
      }
      return !!withdrawal;
    },
    async state(id) {
      return (await Withdrawal.findById(id, { status: 1 }).lean())?.status;
    },
    async waiting() {
      const pending = await Withdrawal.find({ status: "pending" }, { status: 1 }).lean();
      return pending.map((w) => ({ id: String(w._id), state: w.status }));
    },
  },
} satisfies Record<string, Item>;
export type ItemKind = keyof typeof ITEMS;

const nextStep = (kind: ItemKind, from: string) => {
  const { steps } = ITEMS[kind];
  const i = steps.indexOf(from);
  return i >= 0 ? steps[i + 1] : undefined;
};

/** What QStash delivers to POST /internal/jobs/advance. */
export const advanceBody = z
  .object({
    kind: z.enum(Object.keys(ITEMS) as [ItemKind]),
    id: z.string().regex(/^[0-9a-f]{24}$/, "Not an item id"),
    from: z.string(),
    to: z.string(),
  })
  .refine((b) => nextStep(b.kind, b.from) === b.to, { message: "Not the next step", path: ["to"] })
  .meta({ id: "AdvanceJob" });
export type AdvanceJob = z.infer<typeof advanceBody>;

/**
 * Asks QStash to move the item from `from` to the next state in X seconds, while auto-processing
 * is on. The key (item id + target state) makes QStash drop a repeat of the same step. Throws if
 * QStash refuses, so a job handler fails and QStash retries it.
 */
export async function scheduleNext(kind: ItemKind, id: string, from: string, restart?: number) {
  const to = nextStep(kind, from);
  const settings = await loadSettings();
  if (!to || !settings.autoProcessing) return;
  if (!qstash) {
    console.warn(`[jobs] QStash is not set up; ${kind} ${id} stays ${from}`);
    return;
  }
  const body: AdvanceJob = { kind, id, from, to };
  await qstash.publishJSON({
    url: jobUrl("/internal/jobs/advance"),
    body,
    delay: settings.autoProcessingSeconds,
    // A restart needs its own key: QStash drops a key seen in the last 10 minutes, and the step's
    // last message may have fired (and done nothing) while auto was off.
    deduplicationId: `${kind}-${id}-${to}${restart ? `-r${restart}` : ""}`,
  });
  countUsage("qstash");
}

export type AdvanceResult = "moved" | "repeat" | "off" | "stale";

/**
 * One step, when QStash calls back: re-reads the setting and the item, and moves it only if auto
 * is on and it is still where the job expects. A repeat (the item already moved) only makes sure
 * the next step is scheduled.
 */
export async function advance({ kind, id, from, to }: AdvanceJob): Promise<AdvanceResult> {
  if (!(await loadSettings()).autoProcessing) return "off";
  const item: Item = ITEMS[kind];
  const moved = await item.move(id, from, to);
  if (!moved && (await item.state(id)) !== to) return "stale";
  await scheduleNext(kind, id, to);
  return moved ? "moved" : "repeat";
}

/**
 * For an item that just entered its first step (a package paid, a request sent): schedules its
 * next step. Never throws, so the action that created it still succeeds; an item left waiting is
 * picked up by a restart or moved by an admin.
 */
export async function startProcessing(kind: ItemKind, id: string, from: string) {
  try {
    await scheduleNext(kind, id, from);
  } catch (err) {
    console.error(`[jobs] could not schedule ${kind} ${id}`, err);
  }
}

/**
 * When auto-processing is turned back on: schedules every waiting item's next step once. A
 * message still on its way meanwhile is harmless: the second one finds the step done.
 * Returns how many were scheduled.
 */
export async function restartWaiting() {
  const restart = Date.now();
  let scheduled = 0;
  for (const kind of Object.keys(ITEMS) as ItemKind[]) {
    // shortcut: one publish per item, one after another; use QStash's batch call if a restart
    // ever has hundreds of items waiting.
    for (const { id, state } of await ITEMS[kind].waiting()) {
      await scheduleNext(kind, id, state, restart);
      scheduled++;
    }
  }
  return scheduled;
}
