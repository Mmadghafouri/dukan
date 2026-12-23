"use client";

import {
  Check,
  CircleHelp,
  CreditCard,
  FileText,
  Hourglass,
  PackageCheck,
  PackageX,
  RefreshCw,
  RotateCcw,
  Star,
  Truck,
  Wallet,
} from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Price } from "@/components/price";
import { formatDate, formatNumber, formatPrice } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { LineImage, useConditionLabel } from "@/modules/cart/line-parts";
import { ReviewForm } from "@/modules/reviews/review-form";
import { type ToReviewLine, useToReview } from "@/modules/reviews/use-reviews";
import {
  canCancel,
  canReturn,
  type Order,
  type OrderPackage,
  returnUntil,
  STEPS,
  useAutoProcessing,
  useCancelPackage,
  useOrder,
} from "@/modules/orders/use-orders";
import { buttonVariants } from "@/ui/button";
import { ConfirmBox } from "@/ui/confirm-box";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { notify } from "@/ui/toaster";
import { storeInitials } from "@/views/store/store-card";
import { card, OrderPill, refundedAt } from "./parts";
import { ReturnForm } from "./return-form";

const secondary = buttonVariants({ variant: "white", size: "44" });
const line = "flex items-center justify-between gap-3";

/** One order: each package's progress, cancel and return, payment and address (A v2 · Order detail, M-Order). */
export function OrderView({ number }: { number: string }) {
  const t = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const { data: order, isPending } = useOrder(number);

  if (isPending) {
    return (
      <>
        <Skeleton className="h-16 w-80 max-w-full" />
        <div className="flex flex-wrap items-start gap-5">
          <Skeleton className="h-96 flex-[999_1_520px] rounded-2xl max-md:rounded-3xl" />
          <Skeleton className="h-72 flex-[1_1_300px] rounded-2xl max-md:rounded-3xl" />
        </div>
      </>
    );
  }
  if (!order) {
    return (
      <EmptyState
        icon={<PackageX strokeWidth={1.8} />}
        title={t("notFound")}
        text={t("notFoundText")}
        action={
          <Link href="/account/orders" className={buttonVariants({ variant: "white" })}>
            {t("allOrders")}
          </Link>
        }
      />
    );
  }

  const sellers = new Set(order.packages.map((p) => p.store.slug)).size;
  const placed = formatDate(order.createdAt, locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const actions = (
    <>
      <Link href={`/invoice/${order.invoiceNumber}`} className={secondary}>
        <FileText className="size-4" strokeWidth={1.8} aria-hidden />
        {t("invoice")}
      </Link>
      <Link href="/help" className={secondary}>
        <CircleHelp className="size-4 md:hidden" strokeWidth={1.8} aria-hidden />
        {t("help")}
      </Link>
    </>
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight max-md:text-[22px]">
              <span className="max-md:hidden">{t("orderTitle")} </span>
              <bdi dir="ltr">{order.number}</bdi>
            </h1>
            <OrderPill status={order.status} />
          </div>
          <p className="mt-1.5 text-sm text-text-label max-md:mt-0.5 max-md:text-[12.5px]">
            {t("placed", { date: placed })}
            <span className="max-md:hidden">
              {" · "}
              {t("fromSellers", {
                count: order.packages.length,
                n: formatNumber(order.packages.length, locale),
                sellers,
                s: formatNumber(sellers, locale),
              })}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 max-md:hidden">{actions}</div>
      </div>

      <div className="flex flex-wrap items-start gap-5 max-md:flex-col max-md:flex-nowrap max-md:items-stretch max-md:gap-3">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-4 max-md:flex-none max-md:gap-3">
          {order.packages.map((p, i) => (
            <PackageCard key={p.id} pkg={p} n={i + 1} />
          ))}
        </div>
        <aside className="flex flex-[1_1_300px] flex-col gap-4 max-md:flex-none max-md:gap-3">
          <Payment order={order} />
          <Address order={order} />
        </aside>
        <div className="grid grid-cols-2 gap-2 md:hidden [&>a]:rounded-[16px] [&>a]:bg-surface">
          {actions}
        </div>
      </div>
    </>
  );
}

function PackageCard({ pkg, n }: { pkg: OrderPackage; n: number }) {
  const t = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const condition = useConditionLabel();
  const cancel = useCancelPackage();
  const [open, setOpen] = useState<"cancel" | "return" | null>(null);
  const { data: toReview } = useToReview();
  const [reviewing, setReviewing] = useState<ToReviewLine | null>(null);
  const price = formatPrice(pkg.totalCents, locale);
  const day = (at: string) => formatDate(at, locale, { day: "numeric", month: "short" });
  const cancelled = pkg.status === "cancelled";
  const refund = refundedAt(pkg);
  const moving = ["paid", "checking", "sending"].includes(pkg.status);

  function doCancel() {
    cancel.mutate(pkg.id, {
      onSuccess: ({ refundCents }) => {
        notify.success(t("cancelled", { price: formatPrice(refundCents, locale) }));
        setOpen(null);
      },
      onError: (err) =>
        notify.error(
          (err as { error?: { message?: string } } | undefined)?.error?.message ?? t("failed"),
        ),
    });
  }

  const note =
    cancelled && refund
      ? t("cancelledNote", { date: day(refund), price })
      : pkg.status === "return_requested" && pkg.returnRequest
        ? t("returnNote", { reason: t(`reasons.${pkg.returnRequest.reason}`), price })
        : pkg.status === "returned" && refund
          ? t("returnedNote", { date: day(refund), price })
          : null;

  const foot = cancelled
    ? { Icon: PackageX, text: t("notShipping") }
    : pkg.deliveredAt
      ? {
          Icon: PackageCheck,
          text: canReturn(pkg)
            ? t("deliveredOpen", {
                date: day(pkg.deliveredAt),
                until: day(returnUntil(pkg.deliveredAt).toISOString()),
              })
            : t("deliveredOn", { date: day(pkg.deliveredAt) }),
        }
      : pkg.status === "sending"
        ? { Icon: Truck, text: t("onItsWay") }
        : { Icon: Truck, text: t("preparing", { seller: pkg.store.name }) };

  return (
    <article
      aria-label={t("packageOf", { n: formatNumber(n, locale), seller: pkg.store.name })}
      className={cn(card, "flex flex-col gap-4 p-5 max-md:gap-3 max-md:p-4")}
    >
      <div className="flex items-center gap-3">
        <span className="flex size-9.5 flex-none items-center justify-center rounded-[10px] bg-ink text-[13px] font-extrabold text-surface">
          {storeInitials(pkg.store.name)}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-[15px] max-md:text-sm">
            {t("packageOf", { n: formatNumber(n, locale), seller: pkg.store.name })}
          </b>
          <span className="text-[12.5px] text-text-label">
            {pkg.shippingCents
              ? t("shippingFee", { price: formatPrice(pkg.shippingCents, locale) })
              : t("freeShipping")}
          </span>
        </span>
        <OrderPill status={pkg.status} />
      </div>

      {pkg.items.map((item, i) => {
        const line = toReview?.find((l) => l.package === pkg.id && l.offer === item.offer);
        return (
          <div
            key={i}
            className="flex flex-wrap items-center gap-3.5 border-t border-line-divider pt-4 max-md:border-0 max-md:pt-0"
          >
            <LineImage line={item} className="size-14 rounded-[12px]" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {item.productSlug ? (
                  <Link href={`/p/${item.productSlug}`} className="hover:text-brand">
                    {item.title}
                  </Link>
                ) : (
                  item.title
                )}
              </span>
              <span className="block text-[12.5px] text-text-label">
                {[
                  condition(item),
                  ...item.options.map((o) => o.value),
                  item.quantity > 1 && t("qty", { n: formatNumber(item.quantity, locale) }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <Price cents={item.priceCents * item.quantity} className="text-[15px] font-bold" />
            {line && (
              <button
                type="button"
                className={cn(secondary, "h-10 max-md:w-full max-md:bg-soft md:ms-auto")}
                onClick={() => setReviewing(line)}
              >
                <Star className="size-4" strokeWidth={1.8} aria-hidden />
                {t("writeReview")}
              </button>
            )}
          </div>
        );
      })}
      <ReviewForm line={reviewing} onClose={() => setReviewing(null)} />

      {!cancelled && <Steps pkg={pkg} />}
      {moving && <LiveNote />}

      {note && (
        <div
          role="status"
          className={cn(
            "rounded-md px-3.5 py-3 text-[13.5px] leading-normal",
            cancelled ? "bg-error-tint text-error-text" : "bg-page text-text-body",
          )}
        >
          {note}
        </div>
      )}

      <AnimatePresence initial={false}>
        {open === "cancel" && (
          <ConfirmBox
            key="cancel"
            title={t("cancelTitle")}
            text={t("cancelText", { price })}
            confirmLabel={t("cancelYes")}
            cancelLabel={t("keep")}
            onConfirm={() => cancel.isPending || doCancel()}
            onCancel={() => setOpen(null)}
          />
        )}
        {open === "return" && (
          <ReturnForm key="return" packageId={pkg.id} onClose={() => setOpen(null)} />
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-divider pt-3.5 max-md:border-0 max-md:pt-0">
        <span className="flex items-center gap-2 text-[13px] text-text-body">
          <foot.Icon className="size-4 flex-none" strokeWidth={1.8} aria-hidden />
          {foot.text}
        </span>
        {!open && (canCancel(pkg) || canReturn(pkg)) && (
          <span className="flex gap-2 max-md:w-full [&>button]:max-md:flex-1">
            {canCancel(pkg) && (
              <button
                type="button"
                className={cn(secondary, "max-md:bg-soft")}
                onClick={() => setOpen("cancel")}
              >
                {t("cancelPackage")}
              </button>
            )}
            {canReturn(pkg) && (
              <button
                type="button"
                className={cn(secondary, "max-md:bg-soft")}
                onClick={() => setOpen("return")}
              >
                <RotateCcw className="size-4 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden />
                {t("returnItem")}
              </button>
            )}
          </span>
        )}
      </div>
    </article>
  );
}

/** Says how a waiting package moves on: on its own every X s, or when an admin moves it. */
function LiveNote() {
  const t = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const { data: auto } = useAutoProcessing();
  if (!auto) return null;
  return (
    <p className="-mt-1 flex items-center gap-2 text-xs text-text-label">
      {auto.on ? (
        <RefreshCw className="size-3.5 flex-none" strokeWidth={1.8} aria-hidden />
      ) : (
        <Hourglass className="size-3.5 flex-none" strokeWidth={1.8} aria-hidden />
      )}
      {auto.on ? t("liveNote", { s: formatNumber(auto.seconds, locale) }) : t("waitingAdmin")}
    </p>
  );
}

/** Paid, Checking, Sending, Delivered: done steps red with a check and their time. */
function Steps({ pkg }: { pkg: OrderPackage }) {
  const t = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const after = pkg.status === "return_requested" || pkg.status === "returned";
  const reached = after ? STEPS.length : STEPS.indexOf(pkg.status as (typeof STEPS)[number]) + 1;
  const at = (s: string) => pkg.history.find((h) => h.status === s)?.at;

  return (
    <ol aria-label={t("progress")} className="grid grid-cols-4">
      {STEPS.map((step, i) => {
        const done = i < reached;
        const time = at(step);
        return (
          <li key={step} className="relative flex flex-col gap-2 pe-2">
            {i < STEPS.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "absolute start-6.5 end-1 top-2.5 h-0.5 rounded-full transition-colors duration-(--duration-base)",
                  i < reached - 1 ? "bg-brand" : "bg-line-control",
                )}
              />
            )}
            <span
              className={cn(
                "relative z-1 flex size-5.5 items-center justify-center rounded-full transition-colors duration-(--duration-base)",
                done ? "bg-brand text-surface" : "border-2 border-line-control bg-surface",
              )}
            >
              {done && <Check className="size-3" strokeWidth={3} aria-hidden />}
            </span>
            <span
              className={cn(
                "text-[13.5px] max-md:text-xs",
                done ? "text-ink" : "text-text-label",
                i === reached - 1 ? "font-extrabold" : "font-semibold",
              )}
            >
              {t(`status.${step}`)}
              <span className="sr-only">{done ? `, ${t("done")}` : `, ${t("waiting")}`}</span>
            </span>
            <span className="text-xs text-text-label">
              {done && time
                ? formatDate(time, locale, {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : done
                  ? ""
                  : t("waiting")}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Payment({ order }: { order: Order }) {
  const t = useTranslations("Orders");
  const locale = useLocale() as Locale;
  const count = order.packages.reduce((s, p) => s + p.items.reduce((a, i) => a + i.quantity, 0), 0);
  const refunded = order.packages
    .filter((p) => p.status === "cancelled" || p.status === "returned")
    .reduce((s, p) => s + p.totalCents, 0);

  return (
    <section
      aria-labelledby="order-payment"
      className={cn(card, "flex flex-col gap-2.5 p-5 text-[13.5px] max-md:p-4 max-md:text-sm")}
    >
      <h2 id="order-payment" className="mb-1 text-lg font-extrabold max-md:text-base">
        {t("payment")}
      </h2>
      <div className={line}>
        <span className="text-text-support">{t("items", { n: formatNumber(count, locale) })}</span>
        <Price cents={order.itemsTotalCents} />
      </div>
      <div className={line}>
        <span className="text-text-support">{t("shipping")}</span>
        <Price cents={order.shippingCents} />
      </div>
      {order.discount && (
        <div className={line}>
          <span className="text-text-support">
            {t("discount")} <bdi dir="ltr">({order.discount.code})</bdi>
          </span>
          <span dir="ltr" className="tabular-nums">
            −{formatPrice(order.discount.cents, locale)}
          </span>
        </div>
      )}
      <div className={cn(line, "border-t border-line-divider pt-2.5 text-[15px] font-bold")}>
        <span>{t("total")}</span>
        <Price cents={order.totalCents} />
      </div>
      {order.walletCents > 0 && (
        <div className={cn(line, "mt-1.5")}>
          <span className="flex items-center gap-2 text-text-support">
            <Wallet className="size-4" strokeWidth={1.8} aria-hidden />
            {t("wallet")}
          </span>
          <Price cents={order.walletCents} />
        </div>
      )}
      {order.cardCents > 0 && (
        <div className={line}>
          <span className="flex items-center gap-2 text-text-support">
            <CreditCard className="size-4" strokeWidth={1.8} aria-hidden />
            {t("card")}
          </span>
          <Price cents={order.cardCents} />
        </div>
      )}
      {refunded > 0 && (
        <div className={cn(line, "font-semibold text-success-text")}>
          <span className="flex items-center gap-2">
            <RotateCcw className="size-4" strokeWidth={1.8} aria-hidden />
            {t("refunded")}
          </span>
          <Price cents={refunded} />
        </div>
      )}
    </section>
  );
}

function Address({ order }: { order: Order }) {
  const t = useTranslations("Orders");
  const tl = useTranslations("Addresses");
  const a = order.address;
  return (
    <section
      aria-labelledby="order-address"
      className={cn(card, "flex flex-col gap-2 p-5 text-[13.5px] max-md:p-4")}
    >
      <h2 id="order-address" className="mb-1 text-lg font-extrabold max-md:text-base">
        {t("address")}
      </h2>
      {a.label && <b>{tl(`labels.${a.label}`)}</b>}
      <span className="leading-[1.55] text-text-support">
        <bdi>{a.fullName}</bdi>
        <br />
        <bdi>{[a.street, a.building].filter(Boolean).join(", ")}</bdi>
        <br />
        <bdi>{[a.city, a.country].filter(Boolean).join(", ")}</bdi>
        {a.phone && (
          <>
            <br />
            <bdi dir="ltr">{a.phone}</bdi>
          </>
        )}
      </span>
    </section>
  );
}
