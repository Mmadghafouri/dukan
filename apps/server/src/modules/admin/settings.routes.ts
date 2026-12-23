import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { restartWaiting } from "../../jobs/advance.js";
import { errorResponse } from "../../lib/openapi.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import {
  loadSettings,
  SETTING_FIELDS,
  Settings,
  SettingsChange,
} from "../settings/settings.model.js";
import { User } from "../users/user.model.js";
import { adminErrors, requireAdmin } from "./admin.js";

const HISTORY = 20;

const settingsBody = z
  .object({
    autoProcessing: z.boolean(),
    autoProcessingSeconds: z.int().min(5, "5 to 3,600 seconds").max(3600, "5 to 3,600 seconds"),
    commissionPercent: z.number().min(0, "0% to 30%").max(30, "0% to 30%"),
    shippingFeeCents: z.int().min(0, "Not below $0"),
    freeShippingFromCents: z.int().min(0, "Not below $0"),
  })
  .partial()
  .meta({ description: "Only the settings to change" });

const settingsResponse = z.object({
  settings: settingsBody.required(),
  history: z
    .array(
      z.object({
        field: z.enum(SETTING_FIELDS),
        from: z.union([z.number(), z.boolean()]),
        to: z.union([z.number(), z.boolean()]),
        by: z.string().meta({ description: "The admin's name" }),
        at: z.iso.datetime(),
      }),
    )
    .meta({ description: `The last ${HISTORY} changes, newest first` }),
  restarted: z
    .int()
    .optional()
    .meta({ description: "Turning auto-processing on: how many waiting items were scheduled" }),
});

async function current(restarted?: number): Promise<z.infer<typeof settingsResponse>> {
  const [s, changes] = await Promise.all([
    loadSettings(),
    SettingsChange.find().sort({ createdAt: -1, _id: -1 }).limit(HISTORY).lean(),
  ]);
  const names = await User.find({ _id: { $in: changes.map((c) => c.by) } }, { name: 1 }).lean();
  return {
    settings: Object.fromEntries(SETTING_FIELDS.map((f) => [f, s[f]])) as z.infer<
      typeof settingsResponse
    >["settings"],
    history: changes.map((c) => ({
      field: c.field,
      from: c.from as number | boolean,
      to: c.to as number | boolean,
      by: names.find((n) => n._id.equals(c.by))?.name ?? "",
      at: c.createdAt.toISOString(),
    })),
    restarted,
  };
}

export const adminSettingsRouter = Router();
adminSettingsRouter.use(...requireAdmin);

adminSettingsRouter.get("/", async (_req, res) => {
  res.json(await current());
});

adminSettingsRouter.patch("/", validate({ body: settingsBody }), async (req, res) => {
  const input = req.body as z.infer<typeof settingsBody>;
  const before = await loadSettings();
  const changed = SETTING_FIELDS.filter((f) => input[f] !== undefined && input[f] !== before[f]);
  if (changed.length) {
    await Settings.updateOne(
      { _id: "settings" },
      Object.fromEntries(changed.map((f) => [f, input[f]])),
    );
    await SettingsChange.insertMany(
      changed.map((f) => ({ field: f, from: before[f], to: input[f], by: req.user!._id })),
    );
  }
  // Items that waited while auto was off are scheduled again (PRD, step 6).
  const turnedOn = changed.includes("autoProcessing") && input.autoProcessing;
  res.json(await current(turnedOn ? await restartWaiting() : undefined));
});

export const adminSettingsPaths: ZodOpenApiPathsObject = {
  "/api/admin/settings": {
    get: {
      summary: "The platform settings and their change history",
      responses: {
        "200": { description: "The settings", content: json(settingsResponse) },
        ...adminErrors,
      },
    },
    patch: {
      summary: "Change settings; each change is kept in the history",
      description:
        "Turning auto-processing on schedules every waiting item's next step once. Commission and shipping apply to checkouts from now on; placed packages keep theirs.",
      requestBody: { content: json(settingsBody) },
      responses: {
        "200": { description: "Saved", content: json(settingsResponse) },
        "400": errorResponse("A value outside its limits"),
        ...adminErrors,
      },
    },
  },
};
