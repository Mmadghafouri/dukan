"use client";

import { ArrowRight, Check, CircleAlert, Zap } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Price } from "@/components/price";
import { formatDate, formatPrice, parseNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LineImage, useConditionLabel } from "@/modules/cart/line-parts";
import type { CartLine } from "@/modules/cart/use-cart";
import {
  type AdminOrder,
  type AdminPackage,
  fieldsOf,
  useAdminMutation,
  useAdminOrder,
  useAdminSettings,
} from "@/modules/admin/use-admin";
import { Button, buttonVariants } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill } from "@/ui/status-pill";
import { notify } from "@/ui/toaster";
import { initials } from "@/widgets/seller-menu/seller-menu";
import { PageHead, panel, useN } from "./admin-parts";
import { toneOf } from "./orders-view";

const STEPS = ["paid", "checking", "sending", "delivered"] as const;
const REASONS = ["returned", "damaged", "goodwill"] as const;

function useWhen() {
  const locale = useLocale() as Locale;
  return (iso: string) =>
    formatDate(iso, locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** One order: its packages with manual steps, cancel and refund; payment, buyer, activity. */
export function OrderView({ number }: { number: string }) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  const { data: order } = useAdminOrder(number);
  const { data: settings } = useAdminSettings();

  if (order === null) {
    return (
      <EmptyState
        icon={<CircleAlert strokeWidth={1.6} />}
        title={t("order.notFound")}
        text={t("order.notFoundText", { number })}
        action={
          <Link href="/admin/orders" className={buttonVariants({ variant: "white", size: "44" })}>
            {t("order.allOrders")}
          </Link>
        }
      />
    );
  }
  if (!order) {
    return (
      <div className="flex flex-col gap-4" aria-busy>
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-96 rounded-2xl max-md:rounded-3xl" />
      </div>
    );
  }
  const stores = new Set(order.packages.map((p) => p.store.name)).size;
  const auto = settings?.settings;

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <PageHead
        title={t("orderTitle", { number: order.number })}
        sub={t("order.placedBy", {
          date: formatDate(order.placedAt, locale, {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          buyer: order.buyer.name,
          packages: t("orders.packages", {
            count: order.packages.length,
            n: n(order.packages.length),
          }),
          stores: t("order.sellers", { count: stores, n: n(stores) }),
        })}
        note={t("orders.packages", { count: order.packages.length, n: n(order.packages.length) })}
      />

      <section className={cn(panel, "flex flex-col gap-2 p-4 md:hidden")}>
        <span className="text-xs text-text-label">
          {t("order.placed", {
            date: formatDate(order.placedAt, locale, { dateStyle: "medium", timeStyle: "short" }),
          })}
        </span>
        <BuyerLine order={order} />
      </section>

      {auto && (
        <p
          className={cn(
            "flex items-start gap-2.5 rounded-xl px-4 py-3 text-[13.5px]",
            auto.autoProcessing ? "bg-navy-tint text-navy-text" : "bg-amber-tint text-amber-text",
          )}
        >
          <Zap className="mt-0.5 size-4 flex-none" strokeWidth={1.8} aria-hidden />
          {auto.autoProcessing
            ? t("order.autoOn", { n: n(auto.autoProcessingSeconds) })
            : t("order.autoOff")}
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-5 max-lg:grid-cols-1 max-md:gap-3">
        <div className="flex flex-col gap-4 max-md:gap-3">
          {order.packages.map((p, i) => (
            <PackageCard key={p.id} pkg={p} n={i + 1} buyer={order.buyer.name} />
          ))}
        </div>
        <div className="flex flex-col gap-4 max-md:gap-3">
          <Payment order={order} />
          <section className={cn(panel, "flex flex-col gap-3 p-5 max-md:hidden")}>
            <h2 className="text-lg font-bold">{t("order.buyer")}</h2>
            <BuyerLine order={order} />
            {order.address && (
              <p className="text-[13.5px] leading-normal text-text-support">
                {[order.address.street, order.address.building].filter(Boolean).join(t("comma"))}
                <br />
                {[order.address.city, order.address.phone].filter(Boolean).join(" · ")}
              </p>
            )}
            <p className="text-[12.5px] text-text-label">
              {order.buyer.store
                ? t("order.ordersSeller", { n: n(order.buyer.orders), store: order.buyer.store })
                : t("order.ordersCount", { count: order.buyer.orders, n: n(order.buyer.orders) })}
            </p>
          </section>
          <Activity order={order} />
        </div>
      </div>
    </div>
  );
}

function BuyerLine({ order }: { order: AdminOrder }) {
  const t = useTranslations("Admin");
  const n = useN();
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-10 flex-none items-center justify-center rounded-full bg-navy text-[13px] font-extrabold text-surface">
        {initials(order.buyer.name)}
      </span>
      <span className="min-w-0">
        <b className="block text-[14.5px]">{order.buyer.name}</b>
        <span className="block truncate text-[12.5px] text-text-label max-md:hidden" dir="ltr">
          {order.buyer.email}
        </span>
        <span className="block text-[12.5px] text-text-label md:hidden">
          {[
            order.address?.city,
            t("order.ordersCount", { count: order.buyer.orders, n: n(order.buyer.orders) }),
            order.buyer.store && t("order.alsoRuns", { store: order.buyer.store }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    </div>
  );
}

/** The four steps, Paid → Checking → Sending → Delivered, with when each was reached. */
function Steps({ pkg }: { pkg: AdminPackage }) {
  const t = useTranslations("Orders");
  const admin = useTranslations("Admin");
  const when = useWhen();
  const ended = pkg.status === "cancelled" || pkg.status === "returned";
  const reached = pkg.steps.filter((s) => (STEPS as readonly string[]).includes(s.status));
  const last = Math.max(
    ...reached.map((s) => STEPS.indexOf(s.status as (typeof STEPS)[number])),
    0,
  );
  return (
    <ol aria-label={admin("order.steps")} className="grid grid-cols-4 gap-1">
      {STEPS.map((s, i) => {
        const done = i <= last;
        const current = i === last && !ended;
        const at = reached.find((x) => x.status === s)?.at;
        return (
          <li key={s} className="flex min-w-0 flex-col gap-1.5">
            <span className="flex items-center">
              <span
                className={cn(
                  "flex size-5.5 flex-none items-center justify-center rounded-full text-surface transition-colors",
                  ended
                    ? done
                      ? "bg-line-strong"
                      : "border-2 border-line-strong bg-surface"
                    : done
                      ? current
                        ? "bg-brand"
                        : "bg-ink"
                      : "border-2 border-line-strong bg-surface",
                )}
              >
                {done && <Check className="size-3" strokeWidth={3} aria-hidden />}
              </span>
              {i < 3 && (
                <span
                  aria-hidden
                  className={cn(
                    "mx-2 h-0.5 flex-1",
                    i < last && !ended ? "bg-ink" : "bg-line-control",
                  )}
                />
              )}
            </span>
            <b className={cn("text-[13px]", !done && "font-medium text-text-label")}>
              {t(`status.${s}`)}
            </b>
            <span className="truncate text-[11.5px] text-text-label tabular-nums">
              {at ? when(at) : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function PackageCard({ pkg, n: index, buyer }: { pkg: AdminPackage; n: number; buyer: string }) {
  const t = useTranslations("Admin");
  const orders = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const n = useN();
  const condition = useConditionLabel();
  const [open, setOpen] = useState<"cancel" | "refund" | null>(null);
  const step = useAdminMutation((to: NonNullable<AdminPackage["next"]>) =>
    api.POST("/api/admin/packages/{id}/step", { params: { path: { id: pkg.id } }, body: { to } }),
  );
  const cancel = useAdminMutation(() =>
    api.POST("/api/admin/packages/{id}/cancel", { params: { path: { id: pkg.id } } }),
  );
  const failed = () => notify.error(t("saveFailed"));
  const ended = pkg.status === "cancelled" || pkg.status === "returned";
  const canRefund = !ended && pkg.refundableCents > 0;
  const paid = pkg.itemsTotalCents + pkg.shippingCents - pkg.discountShareCents;

  return (
    <article className={cn(panel, "flex flex-col gap-4 p-5 max-md:p-4")}>
      <div className="flex items-center gap-3">
        <span className="flex size-9 flex-none items-center justify-center rounded-md bg-ink text-[11px] font-extrabold text-surface max-md:hidden">
          {initials(pkg.store.name)}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-[14.5px]">
            <span className="md:hidden">{t("order.packageN", { n: n(index) })} · </span>
            {pkg.store.name}
          </b>
          <span className="text-xs text-text-label">
            <span className="max-md:hidden">{t("order.packageN", { n: n(index) })} · </span>
            <span dir="ltr">{pkg.label}</span>
          </span>
        </span>
        <StatusPill tone={toneOf[pkg.status]}>{orders(`status.${pkg.status}`)}</StatusPill>
      </div>

      {pkg.items.map((item, i) => (
        <div
          key={i}
          className="flex items-center gap-3 border-t border-line-divider pt-4 first-of-type:border-0"
        >
          <LineImage line={item} className="size-14 rounded-[12px]" />
          <span className="min-w-0 flex-1">
            <b className="block text-[14px] leading-5">
              {item.title}
              {item.quantity > 1 && ` × ${n(item.quantity)}`}
            </b>
            <span className="text-xs text-text-label">
              {[
                ...item.options.map((o) => o.value),
                condition({ grade: item.grade as CartLine["grade"] }),
              ].join(" · ")}
            </span>
          </span>
          <Price cents={item.priceCents * item.quantity} className="font-bold" />
        </div>
      ))}

      <Steps pkg={pkg} />

      {!ended && (
        <div className="flex flex-wrap gap-2 max-md:grid max-md:grid-cols-2">
          {pkg.next && (
            <Button
              size="44"
              disabled={step.isPending}
              className="max-md:col-span-2 max-md:h-12 max-md:w-fit max-md:bg-ink max-md:px-5"
              onClick={() =>
                step.mutate(pkg.next!, {
                  onSuccess: () =>
                    notify.success(
                      t("order.moved", { n: n(index), status: orders(`status.${pkg.next!}`) }),
                    ),
                  onError: failed,
                })
              }
            >
              {t("order.moveTo", { status: orders(`status.${pkg.next}`) })}
              <ArrowRight className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
            </Button>
          )}
          {pkg.cancellable && (
            <Button
              size="44"
              variant="white"
              aria-expanded={open === "cancel"}
              className="text-error-text max-md:h-12 max-md:bg-soft max-md:text-ink"
              onClick={() => setOpen(open === "cancel" ? null : "cancel")}
            >
              {t("order.cancel")}
            </Button>
          )}
          {canRefund && (
            <Button
              size="44"
              variant="white"
              aria-expanded={open === "refund"}
              className="text-error-text max-md:h-12 max-md:bg-soft max-md:text-ink"
              onClick={() => setOpen(open === "refund" ? null : "refund")}
            >
              {t("order.refundOpen")}
            </Button>
          )}
        </div>
      )}
      {pkg.refundedCents > 0 && (
        <p className="w-fit rounded-md bg-error-tint px-3 py-1.5 text-[12.5px] font-semibold text-error-text">
          {t("order.refunded", { amount: formatPrice(pkg.refundedCents, locale) })}
        </p>
      )}

      <AnimatePresence initial={false}>
        {open === "cancel" && (
          <Box key="cancel">
            <p className="text-[13.5px]">
              <b className="block text-error-text max-md:text-ink">
                {t("order.cancelTitle", { n: n(index) })}
              </b>
              {t("order.cancelText", {
                amount: formatPrice(paid - pkg.refundedCents, locale),
                buyer,
                store: pkg.store.name,
              })}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-fit">
              <Button
                size="44"
                disabled={cancel.isPending}
                onClick={() =>
                  cancel.mutate(undefined, {
                    onSuccess: () => {
                      setOpen(null);
                      notify.success(t("order.cancelled", { n: n(index) }));
                    },
                    onError: failed,
                  })
                }
              >
                {t("order.cancel")}
              </Button>
              <Button size="44" variant="white" onClick={() => setOpen(null)}>
                {t("order.keepIt")}
              </Button>
            </div>
          </Box>
        )}
        {open === "refund" && (
          <Refund
            key="refund"
            pkg={pkg}
            index={index}
            buyer={buyer}
            onClose={() => setOpen(null)}
          />
        )}
      </AnimatePresence>
    </article>
  );
}

function Box({ children, soft }: { children: React.ReactNode; soft?: boolean }) {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div
        className={cn(
          "flex flex-col gap-3 rounded-md p-4 max-md:rounded-[16px] max-md:border-0 max-md:bg-page",
          soft ? "bg-page" : "border border-error-border bg-error-confirm",
        )}
      >
        {children}
      </div>
    </motion.div>
  );
}

function Refund({
  pkg,
  index,
  buyer,
  onClose,
}: {
  pkg: AdminPackage;
  index: number;
  buyer: string;
  onClose: () => void;
}) {
  const t = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const n = useN();
  const [amount, setAmount] = useState((pkg.refundableCents / 100).toFixed(2));
  const [reason, setReason] = useState<(typeof REASONS)[number]>("returned");
  const refund = useAdminMutation(
    (body: { amountCents: number; reason: (typeof REASONS)[number] }) =>
      api.POST("/api/admin/packages/{id}/refund", { params: { path: { id: pkg.id } }, body }),
  );
  const cents = Math.round((parseNumber(amount) ?? 0) * 100);
  const tooMuch = cents > pkg.refundableCents;
  const error =
    fieldsOf(refund.error).amountCents ??
    (tooMuch
      ? t("order.tooMuch", { amount: formatPrice(pkg.refundableCents, locale) })
      : undefined);

  return (
    <Box soft>
      <b className="text-[14px]">{t("order.refundTitle", { n: n(index) })}</b>
      <div className="grid grid-cols-[1fr_1.6fr] gap-3 max-md:grid-cols-1">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`amount-${pkg.id}`}>{t("order.amount")}</Label>
          <span className="relative">
            <span className="absolute inset-y-0 start-3.5 flex items-center text-text-label">
              $
            </span>
            <Input
              id={`amount-${pkg.id}`}
              inputMode="decimal"
              value={amount}
              aria-invalid={!!error}
              onChange={(e) => setAmount(e.target.value)}
              className="ps-7 tabular-nums"
            />
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{t("order.reason")}</Label>
          <Select
            aria-label={t("order.reason")}
            value={reason}
            onValueChange={(v) => v && setReason(v as (typeof REASONS)[number])}
            items={REASONS.map((r) => ({ value: r, label: t(`order.reasons.${r}`) }))}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-error-text">
          {error}
        </p>
      )}
      <p className="text-[12.5px] text-text-label">{t("order.refundNote", { buyer })}</p>
      <div className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-fit">
        <Button
          size="44"
          disabled={refund.isPending || tooMuch || cents <= 0}
          onClick={() =>
            refund.mutate(
              { amountCents: cents, reason },
              {
                onSuccess: () => {
                  onClose();
                  notify.success(t("order.refundDone", { amount: formatPrice(cents, locale) }));
                },
                onError: (e) => !fieldsOf(e).amountCents && notify.error(t("saveFailed")),
              },
            )
          }
        >
          {t("order.refund")}
        </Button>
        <Button size="44" variant="white" onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
    </Box>
  );
}

function Payment({ order }: { order: AdminOrder }) {
  const t = useTranslations("Admin");
  const p = order.payment;
  const line = (label: string, cents: number, cls = "") => (
    <div className={cn("flex items-center justify-between gap-3 text-[13.5px]", cls)}>
      <span className="text-text-label">{label}</span>
      <Price cents={cents} className="text-ink" />
    </div>
  );
  return (
    <section className={cn(panel, "flex flex-col gap-2.5 p-5 max-md:p-4")}>
      <h2 className="mb-1 text-lg font-bold max-md:text-base">{t("order.payment")}</h2>
      {line(t("order.items"), p.itemsTotalCents)}
      {line(t("order.shipping"), p.shippingCents)}
      {p.discount && (
        <div className="flex items-center justify-between gap-3 text-[13.5px]">
          <span className="text-text-label">{t("order.discount", { code: p.discount.code })}</span>
          <span className="text-ink tabular-nums">
            −<Price cents={p.discount.cents} />
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-line-divider pt-2.5 text-[15px] font-extrabold">
        {t("order.total")}
        <Price cents={p.totalCents} />
      </div>
      {p.walletCents > 0 && line(t("order.fromWallet"), p.walletCents)}
      {p.cardCents > 0 && line(t("order.byCard"), p.cardCents)}
      {p.refundedCents > 0 && (
        <div className="flex items-center justify-between gap-3 text-[13.5px] font-bold text-error-text">
          {t("order.refundedTotal")}
          <span className="tabular-nums">
            −<Price cents={p.refundedCents} />
          </span>
        </div>
      )}
    </section>
  );
}

function Activity({ order }: { order: AdminOrder }) {
  const t = useTranslations("Admin");
  const orders = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const n = useN();
  const when = useWhen();
  const text = (a: AdminOrder["activity"][number]) => {
    const pkg = a.package !== undefined ? n(a.package) : "";
    if (a.kind === "placed")
      return t("order.log.placed", { amount: formatPrice(a.amountCents ?? 0, locale) });
    if (a.kind === "refund") {
      return t("order.log.refund", {
        n: pkg,
        amount: formatPrice(a.amountCents ?? 0, locale),
        reason: a.reason ? t(`order.reasons.${a.reason}`) : "",
      });
    }
    return t("order.log.status", { n: pkg, status: a.status ? orders(`status.${a.status}`) : "" });
  };
  return (
    <section className={cn(panel, "flex flex-col p-5 max-md:p-4")}>
      <h2 className="mb-2 text-lg font-bold max-md:text-base">{t("order.activity")}</h2>
      <ol>
        {order.activity.map((a, i) => (
          <li key={i} className="flex gap-3 border-t border-line-divider py-2.5 first:border-0">
            <span
              aria-hidden
              className={cn(
                "mt-1.5 size-2.5 flex-none rounded-full",
                a.by ? (a.kind === "placed" ? "bg-ink" : "bg-brand") : "bg-line-strong",
              )}
            />
            <span className="min-w-0 text-[13.5px]">
              <span className="block font-medium">{text(a)}</span>
              <span className="text-xs text-text-label tabular-nums">
                {when(a.at)} · {a.by ?? t("order.auto")}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
