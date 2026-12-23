import { z } from "zod";
import { jobUrl, qstash } from "../lib/qstash.js";
import { Package, type PackageStatus } from "../modules/orders/order.model.js";
import { loadSettings } from "../modules/settings/settings.model.js";

type Item = {
  /** The states auto-processing walks through, in order. */
  steps: readonly string[];
  /** Moves the item from one state to the next and writes a history entry, only if it is still in `from`. */
  move(id: string, from: string, to: string): Promise<boolean>;
  state(id: string): Promise<string | undefined>;
};

/** Every auto-processable item (PRD, Requests and auto-processing). Later subtasks add the rest. */
export const ITEMS = {
  package: {
    steps: ["paid", "checking", "sending", "delivered"],
    // `from` and `to` are steps: advanceBody only lets the next step through
    async move(id, from, to) {
      const { modifiedCount } = await Package.updateOne(
        { _id: id, status: from as PackageStatus },
        { status: to, $push: { history: { status: to, at: new Date() } } },
      );
      return modifiedCount === 1;
    },
    async state(id) {
      return (await Package.findById(id, { status: 1 }).lean())?.status;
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
export async function scheduleNext(kind: ItemKind, id: string, from: string) {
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
    deduplicationId: `${kind}-${id}-${to}`,
  });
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
