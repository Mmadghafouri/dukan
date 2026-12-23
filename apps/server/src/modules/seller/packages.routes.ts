import { Router } from "express";
import { z } from "zod";
import type { ZodOpenApiPathsObject } from "zod-openapi";
import { ITEMS, startProcessing } from "../../jobs/advance.js";
import { errorResponse } from "../../lib/openapi.js";
import { HttpError } from "../../middleware/errors.js";
import { validate } from "../../middleware/validate.js";
import { json } from "../auth/auth.routes.js";
import { Package, PACKAGE_STATUSES, type PackageStatus } from "../orders/order.model.js";
import { User } from "../users/user.model.js";
import { packageLabels, requireStore, shortName, storeErrors, storeOf } from "./seller.js";

/** The Packages page's tabs and the statuses each shows. */
export const PACKAGE_TABS = {
  to_handle: ["paid", "checking"],
  on_the_way: ["sending"],
  done: ["delivered", "return_requested", "returned", "cancelled"],
} as const satisfies Record<string, readonly PackageStatus[]>;
type Tab = keyof typeof PACKAGE_TABS;
const TABS = Object.keys(PACKAGE_TABS) as [Tab, ...Tab[]];

// The two steps a seller may take by hand; the courier confirms delivery.
const BY_HAND: Partial<Record<PackageStatus, "checking" | "sending">> = {
  paid: "checking",
  checking: "sending",
};
const PAGE_SIZE = 20;

const listQuery = z.object({
  tab: z.enum(TABS).default("to_handle"),
  page: z.coerce.number().int().min(1).default(1),
});

const sellerPackage = z
  .object({
    id: z.string(),
    label: z.string().meta({ description: "PK-<order digits>-<package number>, e.g. PK-10521-2" }),
    order: z.string(),
    placedAt: z.iso.datetime(),
    buyer: z.string().meta({ description: "First name and initial, e.g. Ali H." }),
    city: z.string().optional(),
    items: z.array(
      z.object({
        title: z.string(),
        options: z.array(z.object({ label: z.string(), value: z.string() })),
        image: z.string().optional(),
        quantity: z.int(),
        priceCents: z.int(),
      }),
    ),
    itemsTotalCents: z.int(),
    shippingCents: z.int(),
    status: z.enum(PACKAGE_STATUSES),
    next: z
      .enum(["checking", "sending"])
      .optional()
      .meta({ description: "The step the seller can take now, if any" }),
  })
  .meta({ id: "SellerPackage" });

const listResponse = z.object({
  counts: z.object({ to_handle: z.int(), on_the_way: z.int(), done: z.int() }),
  packages: z.array(sellerPackage).meta({ description: "Newest first" }),
  total: z.int(),
  page: z.int(),
  pageSize: z.int(),
});

const idParams = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/, "Not a package id") });
const stepBody = z.object({ status: z.enum(["checking", "sending"]) });

export const sellerPackagesRouter = Router();

sellerPackagesRouter.get("/", ...requireStore, validate({ query: listQuery }), async (req, res) => {
  const { tab, page } = req.query as unknown as z.infer<typeof listQuery>;
  const store = storeOf(res)._id;
  const filter = { store, status: { $in: [...PACKAGE_TABS[tab]] } };
  const [counts, total, pkgs] = await Promise.all([
    Package.aggregate<{ _id: PackageStatus; n: number }>([
      { $match: { store } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    Package.countDocuments(filter),
    Package.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);
  const [labels, buyers] = await Promise.all([
    packageLabels(pkgs),
    User.find({ _id: { $in: pkgs.map((p) => p.user) } }, { name: 1 }).lean(),
  ]);
  const nameOf = new Map(buyers.map((u) => [String(u._id), u.name]));
  const count = (statuses: readonly string[]) =>
    counts.filter((c) => statuses.includes(c._id)).reduce((n, c) => n + c.n, 0);

  const body: z.infer<typeof listResponse> = {
    counts: {
      to_handle: count(PACKAGE_TABS.to_handle),
      on_the_way: count(PACKAGE_TABS.on_the_way),
      done: count(PACKAGE_TABS.done),
    },
    packages: pkgs.map((p) => {
      const { label, order, city } = labels.get(String(p._id))!;
      return {
        id: String(p._id),
        label,
        order,
        placedAt: p.createdAt.toISOString(),
        buyer: shortName(nameOf.get(String(p.user)) ?? ""),
        city,
        items: p.items.map((i) => ({
          title: i.title ?? "",
          options: i.options.map((o) => ({ label: o.label ?? "", value: o.value ?? "" })),
          image: i.image ?? undefined,
          quantity: i.quantity,
          priceCents: i.priceCents,
        })),
        itemsTotalCents: p.itemsTotalCents,
        shippingCents: p.shippingCents,
        status: p.status,
        next: BY_HAND[p.status],
      };
    }),
    total,
    page,
    pageSize: PAGE_SIZE,
  };
  res.json(body);
});

sellerPackagesRouter.post(
  "/:id/status",
  ...requireStore,
  validate({ params: idParams, body: stepBody }),
  async (req, res) => {
    const id = req.params.id as string;
    const { status } = req.body as z.infer<typeof stepBody>;
    const pkg = await Package.findOne({ _id: id, store: storeOf(res)._id }, { status: 1 }).lean();
    if (!pkg) throw new HttpError(404, "not_found", "No such package in your store");
    if (BY_HAND[pkg.status] !== status) {
      throw new HttpError(409, "not_allowed", `A ${pkg.status} package cannot be marked ${status}`);
    }
    // Tells the buyer, like auto-processing does; it may have moved the package a moment ago.
    if (!(await ITEMS.package.move(id, pkg.status, status, req.user!._id))) {
      throw new HttpError(409, "not_allowed", "The package has just moved on");
    }
    await startProcessing("package", id, status);
    res.json({ status });
  },
);

export const sellerPackagesPaths: ZodOpenApiPathsObject = {
  "/api/seller/packages": {
    get: {
      summary: "The store's packages in one tab of the Packages page, with each tab's count",
      requestParams: { query: listQuery },
      responses: {
        "200": { description: "One page of packages", content: json(listResponse) },
        ...storeErrors,
      },
    },
  },
  "/api/seller/packages/{id}/status": {
    post: {
      summary:
        "Marks a package Checking (from Paid) or Sending (from Checking) and tells the buyer",
      requestParams: { path: idParams },
      requestBody: { content: json(stepBody) },
      responses: {
        "200": { description: "Moved", content: json(stepBody) },
        "400": errorResponse("Not a step a seller can take"),
        ...storeErrors,
        "409": errorResponse("Not the package's next step (not_allowed)"),
      },
    },
  },
};
