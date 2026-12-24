"use client";

import { Inbox, Info } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useState } from "react";
import { formatDate, formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  type AdminRequest,
  type RequestType,
  fieldsOf,
  useAdminCategories,
  useAdminMutation,
  useAdminRequests,
  useAdminSettings,
} from "@/modules/admin/use-admin";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chip";
import { EmptyState } from "@/ui/empty-state";
import { Label } from "@/ui/label";
import { Segmented } from "@/ui/segmented";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { Textarea } from "@/ui/textarea";
import { notify } from "@/ui/toaster";
import { card, mcard, PageHead, Pager, range, th, useN } from "./admin-parts";
import { CategoryEditor } from "./categories-view";

const TYPES = ["all", "seller", "admin", "return", "withdrawal", "category"] as const;
type View = "waiting" | "handled";

const typeClass: Record<RequestType, string> = {
  admin: "bg-ink text-surface",
  seller: "bg-pill-navy text-pill-navy-text",
  return: "bg-pill-grey text-pill-grey-text",
  withdrawal: "bg-pill-green text-pill-green-text",
  category: "bg-tile-violet text-tile-violet-ink",
};

function TypePill({ type }: { type: RequestType }) {
  const t = useTranslations("Admin");
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold whitespace-nowrap max-md:text-[11.5px]",
        typeClass[type],
      )}
    >
      {t(`requests.types.${type}`)}
    </span>
  );
}

/** Seller, admin, new category, return and withdrawal requests, waiting or handled. */
export function RequestsView() {
  const t = useTranslations("Admin");
  const n = useN();
  const [view, setView] = useState<View>("waiting");
  const [type, setType] = useState<(typeof TYPES)[number]>("all");
  const [page, setPage] = useState(1);
  const { data } = useAdminRequests({ view, type, page });
  // The other view's total, for the mobile tabs
  const other = useAdminRequests({
    view: view === "waiting" ? "handled" : "waiting",
    type: "all",
    page: 1,
  }).data;
  const settings = useAdminSettings().data?.settings;
  const totals = {
    waiting: view === "waiting" ? data?.counts.all : other?.counts.all,
    handled: view === "handled" ? data?.counts.all : other?.counts.all,
  };
  const shown = !data
    ? ""
    : data.total === 0
      ? t("requests.none")
      : t("requests.shown", {
          ...Object.fromEntries(
            Object.entries(range(page, data.pageSize, data.total)).map(([k, v]) => [k, n(v)]),
          ),
          total: n(data.total),
        });
  const pick = (v: View) => {
    setView(v);
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("pages.requests")}
        sub={
          settings &&
          (settings.autoProcessing
            ? t("requests.subOn", { n: n(settings.autoProcessingSeconds) })
            : t("requests.subOff"))
        }
        note={t("requests.note")}
      />
      <Segmented
        aria-label={t("requests.show")}
        value={view}
        onValueChange={(v) => pick(v as View)}
        className="h-12 bg-surface md:hidden"
        options={(["waiting", "handled"] as const).map((v) => ({
          value: v,
          label: `${t(`requests.views.${v}`)}${totals[v] === undefined ? "" : ` ${n(totals[v])}`}`,
        }))}
      />
      <div className="flex flex-wrap items-center gap-2 max-md:-mx-5 max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto max-md:px-5">
        {TYPES.map((k) => (
          <Chip
            key={k}
            pressed={type === k}
            count={data ? n(data.counts[k] ?? 0) : undefined}
            onClick={() => {
              setType(k);
              setPage(1);
            }}
          >
            {t(`requests.chips.${k}`)}
          </Chip>
        ))}
        <Segmented
          aria-label={t("requests.show")}
          value={view}
          onValueChange={(v) => pick(v as View)}
          className="ms-auto w-56 max-md:hidden"
          options={(["waiting", "handled"] as const).map((v) => ({
            value: v,
            label: t(`requests.views.${v}`),
          }))}
        />
      </div>

      {!data ? (
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      ) : data.requests.length === 0 ? (
        <EmptyState
          icon={<Inbox strokeWidth={1.6} />}
          title={t("requests.empty")}
          text={t("requests.emptyText")}
          action={
            type === "all" ? null : (
              <Button variant="white" size="44" onClick={() => setType("all")}>
                {t("clearFilters")}
              </Button>
            )
          }
        />
      ) : (
        <>
          <section className={cn(card, "overflow-hidden max-md:hidden")}>
            <table className="w-full table-fixed text-[13.5px]">
              <thead className="bg-page">
                <tr>
                  <th scope="col" className={cn(th, "w-[15%]")}>
                    {t("requests.cols.request")}
                  </th>
                  <th scope="col" className={cn(th, "w-[16%]")}>
                    {t("requests.cols.from")}
                  </th>
                  <th scope="col" className={cn(th, "w-[25%]")}>
                    {t("requests.cols.details")}
                  </th>
                  <th scope="col" className={cn(th, "w-[14%]")}>
                    {t("cols.status")}
                  </th>
                  <th scope="col" className={cn(th, "w-[30%] text-end")}>
                    {t("requests.cols.action")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.requests.map((r) => (
                  <RequestRow
                    key={`${r.type}-${r.id}`}
                    request={r}
                    seconds={settings?.autoProcessingSeconds}
                  />
                ))}
              </tbody>
            </table>
            <Pager
              page={page}
              pageSize={data.pageSize}
              total={data.total}
              shown={shown}
              onPage={setPage}
            />
          </section>

          <div className="flex flex-col gap-3 md:hidden">
            {data.requests.map((r) => (
              <RequestCard
                key={`${r.type}-${r.id}`}
                request={r}
                seconds={settings?.autoProcessingSeconds}
              />
            ))}
            <Pager
              page={page}
              pageSize={data.pageSize}
              total={data.total}
              shown={shown}
              onPage={setPage}
            />
          </div>
        </>
      )}
    </div>
  );
}

/** Who sent it, a line about it and a second line, in the page's language. */
function useLines(r: AdminRequest) {
  const t = useTranslations("Admin");
  const orders = useTranslations("Orders");
  const sell = useTranslations("Sell");
  const locale = useLocale() as Locale;
  const price = (cents: number) => formatPrice(cents, locale);
  switch (r.type) {
    case "seller":
      return {
        who: r.who.name,
        whoNote: r.who.email ?? "",
        detail: t("requests.storeIn", { store: r.store, city: r.city }),
        detail2: [r.categories.join(", "), sell(`conditions.${r.condition}`)]
          .filter(Boolean)
          .join(" · "),
      };
    case "admin":
      return {
        who: r.who.name,
        whoNote: r.who.email ?? "",
        detail: `“${r.reason}”`,
        detail2: t("requests.wantsAccess"),
      };
    case "category":
      return {
        who: r.store,
        whoNote: t("requests.sellerName", { name: r.who.name }),
        detail: r.parent
          ? t("requests.newUnder", { name: r.name, parent: r.parent.name })
          : t("requests.newTop", { name: r.name }),
        detail2: r.note ? `“${r.note}”` : "",
      };
    case "return":
      return {
        who: r.who.name,
        whoNote: t("requests.orderFrom", { order: r.order, store: r.store }),
        detail: t("requests.refundItem", { item: r.item, amount: price(r.refundCents) }),
        detail2: t("requests.reason", { reason: orders(`reasons.${r.reason}`) }),
      };
    case "withdrawal":
      return {
        who: r.store,
        whoNote: t("requests.seller"),
        detail: t("requests.payout", { amount: price(r.amountCents) }),
        detail2: t("requests.available", { amount: price(r.availableCents) }),
      };
  }
}

const APPROVE = {
  seller: "approveStore",
  admin: "makeAdmin",
  return: "refund",
  withdrawal: "payOut",
  category: "addCategory",
} as const;

function StatePill({ request: r, seconds }: { request: AdminRequest; seconds?: number }) {
  const t = useTranslations("Admin");
  const n = useN();
  if (r.waiting) {
    return r.manual ? (
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-surface px-2.5 text-xs font-bold whitespace-nowrap text-ink shadow-[inset_0_0_0_1px_var(--color-line-control)] max-md:bg-brand-tint max-md:text-brand-deep max-md:shadow-none">
        <span aria-hidden className="size-1.5 rounded-full bg-brand max-md:hidden" />
        {t("requests.waitingForYou")}
      </span>
    ) : (
      <StatusPill tone="grey" className="gap-1.5">
        <span aria-hidden className="size-1.5 rounded-full bg-text-label max-md:hidden" />
        {t("requests.autoIn", { n: n(seconds ?? 0) })}
      </StatusPill>
    );
  }
  const rejected = r.status === "rejected";
  return (
    <StatusPill tone={rejected ? "red" : "green"} className="gap-1.5">
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", rejected ? "bg-error-text" : "bg-live")}
      />
      {t(`requests.done.${r.status as "approved"}`)}
    </StatusPill>
  );
}

/** Approve, Reject and the boxes they open, shared by the row and the card. */
function useActions(r: AdminRequest) {
  const t = useTranslations("Admin");
  const [open, setOpen] = useState<"reject" | "add">();
  const approve = useAdminMutation(() =>
    api.POST("/api/admin/requests/{type}/{id}/approve", {
      params: { path: { type: r.type as Exclude<RequestType, "category">, id: r.id } },
    }),
  );
  const onApprove = () =>
    r.type === "category"
      ? setOpen((o) => (o === "add" ? undefined : "add"))
      : approve.mutate(undefined, {
          onSuccess: () => notify.success(t(`requests.approved.${r.type}`, { name: r.who.name })),
          onError: () => notify.error(t("saveFailed")),
        });
  return {
    open,
    close: () => setOpen(undefined),
    toggleReject: () => setOpen((o) => (o === "reject" ? undefined : "reject")),
    onApprove,
    busy: approve.isPending,
    label: t(`requests.${APPROVE[r.type]}`),
  };
}

function Boxes({
  request: r,
  open,
  onClose,
}: {
  request: AdminRequest;
  open?: "reject" | "add";
  onClose: () => void;
}) {
  const { data: categories } = useAdminCategories();
  return (
    <AnimatePresence initial={false}>
      {open === "reject" && <RejectBox key="reject" request={r} onClose={onClose} />}
      {open === "add" && r.type === "category" && categories && (
        <motion.div
          key="add"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="overflow-hidden text-start"
        >
          <CategoryEditor
            categories={categories}
            path=""
            request={{ id: r.id, name: r.name, locale: r.locale, parent: r.parent?.id }}
            onCreated={onClose}
            onDeleted={onClose}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function RequestRow({ request: r, seconds }: { request: AdminRequest; seconds?: number }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const lines = useLines(r);
  const a = useActions(r);
  const when = (iso: string) =>
    formatDate(iso, locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <Fragment>
      <tr className={cn("border-line-divider align-top", !a.open && "border-b last:border-0")}>
        <th scope="row" className="px-4 py-3.5 text-start font-normal">
          <TypePill type={r.type} />
          <span className="mt-1.5 block text-xs whitespace-nowrap text-text-label tabular-nums">
            {when(r.at)}
          </span>
        </th>
        <td className="px-4 py-3.5">
          <b className="block truncate font-semibold">{lines.who}</b>
          <span className="block truncate text-[12.5px] text-text-label">{lines.whoNote}</span>
        </td>
        <td className="px-4 py-3.5 leading-snug">
          <span className="break-words">{lines.detail}</span>
          {lines.detail2 && (
            <span className="block text-[12.5px] break-words text-text-label">{lines.detail2}</span>
          )}
          {r.type === "admin" && r.waiting && (
            <span className="mt-2.5 flex gap-2 rounded-[10px] bg-page px-2.5 py-2 text-[12.5px] leading-normal text-text-body">
              <Info className="mt-0.5 size-3.5 flex-none" strokeWidth={1.8} aria-hidden />
              {t("requests.adminNote")}
            </span>
          )}
        </td>
        <td className="px-4 py-3.5">
          <StatePill request={r} seconds={seconds} />
        </td>
        <td className="px-4 py-3.5 text-end">
          {r.waiting ? (
            <span className="inline-flex flex-wrap justify-end gap-2">
              <Button
                size="44"
                className="h-9.5 px-3 text-[12.5px]"
                disabled={a.busy}
                aria-expanded={r.type === "category" ? a.open === "add" : undefined}
                onClick={a.onApprove}
              >
                {a.label}
              </Button>
              <Button
                size="44"
                variant="white"
                className="h-9.5 px-3 text-[12.5px]"
                aria-expanded={a.open === "reject"}
                onClick={a.toggleReject}
              >
                {t("requests.reject")}
              </Button>
            </span>
          ) : (
            <Handled request={r} />
          )}
        </td>
      </tr>
      {a.open && (
        <tr className="border-b border-line-divider last:border-0">
          <td colSpan={5} className="px-4 pb-4">
            <Boxes request={r} open={a.open} onClose={a.close} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

/** When it was handled, and the reason it was turned down. */
function Handled({ request: r }: { request: AdminRequest }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  return (
    <span className="text-[13px] text-text-label">
      {r.handledAt &&
        t("requests.handledAt", {
          when: formatDate(r.handledAt, locale, {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }),
        })}
      {r.rejectReason && <span className="block break-words">“{r.rejectReason}”</span>}
    </span>
  );
}

function RejectBox({ request: r, onClose }: { request: AdminRequest; onClose: () => void }) {
  const t = useTranslations("Admin");
  const [reason, setReason] = useState("");
  const reject = useAdminMutation((text: string) =>
    api.POST("/api/admin/requests/{type}/{id}/reject", {
      params: { path: { type: r.type, id: r.id } },
      body: { reason: text },
    }),
  );
  const error = fieldsOf(reject.error).reason;
  const id = `reject-${r.type}-${r.id}`;
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="overflow-hidden text-start"
    >
      <div
        role="group"
        aria-label={t("requests.rejectTitle")}
        className="flex flex-col gap-3 rounded-md border border-error-border bg-error-confirm p-4 max-md:rounded-[16px] max-md:border-0 max-md:bg-page"
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={id}>{t("requests.rejectReason")}</Label>
          <Textarea
            id={id}
            value={reason}
            maxLength={300}
            aria-invalid={!!error}
            onChange={(e) => setReason(e.target.value)}
          />
          {error && <span className="text-[13px] text-error-text">{error}</span>}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-fit">
          <Button
            size="44"
            disabled={reject.isPending}
            onClick={() =>
              reject.mutate(reason.trim(), {
                onSuccess: () => notify.success(t("requests.rejected")),
                onError: (e) => !fieldsOf(e).reason && notify.error(t("saveFailed")),
              })
            }
          >
            {t("requests.reject")}
          </Button>
          <Button size="44" variant="white" onClick={onClose}>
            {t("keep")}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

function RequestCard({ request: r, seconds }: { request: AdminRequest; seconds?: number }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const lines = useLines(r);
  const a = useActions(r);
  return (
    <article className={cn(mcard, "flex flex-col gap-2.5 p-4")}>
      <div className="flex items-center justify-between gap-2">
        <TypePill type={r.type} />
        <span className="text-[12.5px] text-text-label tabular-nums">
          {formatDate(r.at, locale, {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
      <span className="text-[13px] leading-[18px]">
        <b className="block text-[14.5px]">{lines.who}</b>
        <span className="text-text-label">{lines.whoNote}</span>
      </span>
      <div className="rounded-xl bg-page px-3 py-2.5 text-[13px] leading-[18px]">
        <b className="block break-words">{lines.detail}</b>
        {lines.detail2 && <span className="break-words text-text-label">{lines.detail2}</span>}
      </div>
      {r.type === "admin" && r.waiting && (
        <span className="flex gap-2 rounded-xl bg-page px-3 py-2.5 text-[13px] leading-[18px] text-text-body">
          <Info className="mt-0.5 size-3.5 flex-none" strokeWidth={1.8} aria-hidden />
          {t("requests.adminNote")}
        </span>
      )}
      {r.waiting ? (
        <>
          <div>
            <StatePill request={r} seconds={seconds} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button size="48" variant="ink" disabled={a.busy} onClick={a.onApprove}>
              {a.label}
            </Button>
            <Button
              size="48"
              variant="soft"
              className="text-error-text"
              aria-expanded={a.open === "reject"}
              onClick={a.toggleReject}
            >
              {t("requests.reject")}
            </Button>
          </div>
          <Boxes request={r} open={a.open} onClose={a.close} />
        </>
      ) : (
        <div className="flex items-center justify-between gap-2.5 rounded-xl bg-page px-3 py-2.5">
          <StatePill request={r} seconds={seconds} />
          <Handled request={r} />
        </div>
      )}
    </article>
  );
}
