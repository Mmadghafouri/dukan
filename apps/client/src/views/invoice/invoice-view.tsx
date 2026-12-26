"use client";

import { ArrowLeft, Download, FileX, Printer, Share2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Count } from "@/components/count";
import { Logo } from "@/components/logo";
import { Price } from "@/components/price";
import { formatDate, formatNumber, formatPrice } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useShare } from "@/lib/use-share";
import { useMe } from "@/modules/auth/use-me";
import { useConditionLabel } from "@/modules/cart/line-parts";
import { type Order, useOrder } from "@/modules/orders/use-orders";
import { Button, buttonVariants } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";

const mobileCard = "rounded-3xl bg-surface p-4";
const row = "flex justify-between gap-6 text-[13.5px] text-text-body";
const strong =
  "flex justify-between gap-6 border-t border-line-divider pt-2.5 text-[15px] font-extrabold";

/**
 * The order's invoice (A v2 · Invoice, M-Invoice): `number` is INV-…, the order's own number with
 * another prefix. Download PDF is the browser's print to PDF; printing leaves only the invoice.
 */
export function InvoiceView({ number }: { number: string }) {
  const t = useTranslations("Invoice");
  const share = useShare();
  const orderNumber = number.replace(/^INV-/, "SA-");
  const { data: order, isPending } = useOrder(orderNumber);
  const print = () => window.print();

  if (isPending) {
    return (
      <main className="mx-auto flex w-full max-w-205 flex-col gap-4 px-5 py-7">
        <Skeleton className="h-10 w-60" />
        <Skeleton className="h-200 rounded-[20px] max-md:rounded-3xl" />
      </main>
    );
  }
  if (!order) {
    return (
      <main className="mx-auto flex w-full max-w-120 flex-1 flex-col justify-center px-5 py-10">
        <EmptyState
          icon={<FileX strokeWidth={1.8} />}
          title={t("notFound")}
          text={t("notFoundText")}
          action={
            <Link href="/account/orders" className={buttonVariants({ variant: "white" })}>
              {t("allOrders")}
            </Link>
          }
        />
      </main>
    );
  }

  const back = `/account/orders/${order.number}`;
  return (
    <main className="mx-auto flex w-full max-w-320 flex-col gap-5 px-8 pt-7 pb-16 max-md:gap-3 max-md:px-5 max-md:pt-4 max-md:pb-28 print:max-w-none print:p-0">
      {/* Desktop: back, Print, Download PDF */}
      <div className="flex flex-wrap items-center justify-between gap-4 max-md:hidden print:hidden">
        <Link
          href={back}
          className="flex items-center gap-1.5 text-sm font-semibold text-text-body hover:text-ink"
        >
          <ArrowLeft className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
          {t("back", { order: order.number })}
        </Link>
        <span className="flex gap-2">
          <Button variant="white" size="44" onClick={print}>
            <Printer className="size-4" strokeWidth={1.8} aria-hidden />
            {t("print")}
          </Button>
          <Button size="44" onClick={print}>
            <Download className="size-4" strokeWidth={1.8} aria-hidden />
            {t("download")}
          </Button>
        </span>
      </div>
      {/* Mobile: back, title, share */}
      <div className="flex items-center justify-between md:hidden print:hidden">
        <Link
          href={back}
          aria-label={t("backShort")}
          className="flex size-11 items-center justify-center rounded-full bg-surface"
        >
          <ArrowLeft className="size-5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
        </Link>
        <b className="text-base">{t("title")}</b>
        <button
          type="button"
          aria-label={t("shareLabel")}
          onClick={() => void share(`${t("title")} ${order.invoiceNumber}`)}
          className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-surface"
        >
          <Share2 className="size-5" strokeWidth={1.8} aria-hidden />
        </button>
      </div>

      <Desktop order={order} />
      <Mobile order={order} />

      <div className="fixed inset-x-4 bottom-4 z-10 grid grid-cols-2 gap-2 rounded-3xl bg-surface p-2 shadow-[0_10px_30px_rgb(15_17_21/0.12)] md:hidden print:hidden">
        <Button
          variant="soft"
          size="48"
          className="rounded-[16px]"
          onClick={() => void share(`${t("title")} ${order.invoiceNumber}`)}
        >
          <Share2 className="size-4.5" strokeWidth={1.8} aria-hidden />
          {t("share")}
        </Button>
        <Button size="48" className="rounded-[16px]" onClick={print}>
          <Download className="size-4.5" strokeWidth={1.8} aria-hidden />
          {t("download")}
        </Button>
      </div>
    </main>
  );
}

function useInvoice(order: Order) {
  const locale = useLocale() as Locale;
  const { data: me } = useMe();
  const items = order.packages.flatMap((p) =>
    p.items.map((item) => ({ item, seller: p.store.name })),
  );
  const count = items.reduce((s, { item }) => s + item.quantity, 0);
  const a = order.address;
  return {
    items,
    count,
    issued: formatDate(order.createdAt, locale),
    sellers: [...new Set(order.packages.map((p) => p.store.name))],
    street: [a.street, a.building].filter(Boolean).join(", "),
    city: [a.city, a.country].filter(Boolean).join(", "),
    email: me?.email,
    n: (v: number) => formatNumber(v, locale),
    minus: (cents: number) => (
      <span dir="ltr" className="tabular-nums">
        −{formatPrice(cents, locale)}
      </span>
    ),
  };
}

function PaidPill() {
  const t = useTranslations("Invoice");
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-pill-green px-2.5 py-0.75 text-xs font-bold text-pill-green-text">
      <span aria-hidden className="size-1.75 rounded-full bg-success-text" />
      {t("paid")}
    </span>
  );
}

/** Items, shipping and total, then how it was paid and the balance due. */
function Totals({ order, className }: { order: Order; className?: string }) {
  const t = useTranslations("Invoice");
  const { count, n, minus } = useInvoice(order);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className={row}>
        <span>{t("items", { n: n(count) })}</span>
        <Price cents={order.itemsTotalCents} />
      </div>
      <div className={row}>
        <span>{t("shipping", { count: order.packages.length, n: n(order.packages.length) })}</span>
        <Price cents={order.shippingCents} />
      </div>
      {order.discount && (
        <div className={row}>
          <span>
            {t("discount")} <bdi dir="ltr">({order.discount.code})</bdi>
          </span>
          {minus(order.discount.cents)}
        </div>
      )}
      <div className={strong}>
        <span>{t("total")}</span>
        <Price cents={order.totalCents} />
      </div>
      {order.walletCents > 0 && (
        <div className={row}>
          <span>{t("fromWallet")}</span>
          {minus(order.walletCents)}
        </div>
      )}
      {order.cardCents > 0 && (
        <div className={row}>
          <span>{t("byCard")}</span>
          {minus(order.cardCents)}
        </div>
      )}
      <div className={strong}>
        <span>{t("due")}</span>
        <Price cents={0} />
      </div>
    </div>
  );
}

function Desktop({ order }: { order: Order }) {
  const t = useTranslations("Invoice");
  const condition = useConditionLabel();
  const { items, issued, sellers, street, city, email } = useInvoice(order);
  const label = "mb-1 block text-xs font-semibold tracking-wide text-text-label uppercase";

  return (
    <article
      aria-label={`${t("title")} ${order.invoiceNumber}`}
      className="mx-auto box-border flex w-205 max-w-full flex-col gap-8 rounded-[20px] bg-surface px-14 py-12 shadow-[0_1px_2px_rgb(15_17_21/0.06)] max-md:hidden print:flex print:w-full print:px-0 print:py-0 print:shadow-none"
    >
      <div className="flex items-start justify-between gap-6">
        <div className="flex flex-col gap-3.5">
          <Logo />
          <h1 className="text-[34px] font-extrabold tracking-[-0.02em]">{t("title")}</h1>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-5 gap-y-1.5 text-[13.5px]">
          <dt className="text-text-label">{t("title")}</dt>
          <dd dir="ltr" className="text-end font-bold tabular-nums">
            {order.invoiceNumber}
          </dd>
          <dt className="text-text-label">{t("order")}</dt>
          <dd dir="ltr" className="text-end font-bold tabular-nums">
            {order.number}
          </dd>
          <dt className="text-text-label">{t("issued")}</dt>
          <dd className="text-end font-bold">{issued}</dd>
          <dt className="text-text-label">{t("status")}</dt>
          <dd className="text-end">
            <PaidPill />
          </dd>
        </dl>
      </div>

      <div className="grid grid-cols-2 gap-6 text-[13.5px] leading-[1.6]">
        <div>
          <span className={label}>{t("billedTo")}</span>
          <b>{order.address.fullName}</b>
          <br />
          <bdi>{street}</bdi>
          <br />
          <bdi>{city}</bdi>
          <br />
          <span className="text-text-label">
            {email && <bdi dir="ltr">{email}</bdi>}
            {email && order.address.phone && " · "}
            {order.address.phone && <bdi dir="ltr">{order.address.phone}</bdi>}
          </span>
        </div>
        <div>
          <span className={label}>{t("soldThrough")}</span>
          {t("soldText")}
          <br />
          <span className="text-text-label">{t("sellers", { list: sellers.join(", ") })}</span>
        </div>
      </div>

      <table className="w-full text-[13.5px]">
        <thead>
          <tr className="bg-page text-xs text-text-label">
            {(
              [
                ["item", "w-[42%] text-start"],
                ["seller", "w-[18%] text-start"],
                ["condition", "w-[16%] text-start"],
                ["qty", "w-[8%] text-center"],
                ["price", "w-[16%] text-end"],
              ] as const
            ).map(([col, cls]) => (
              <th
                key={col}
                scope="col"
                className={cn("border-y border-line-card px-3 py-2.5 font-semibold", cls)}
              >
                {t(`cols.${col}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map(({ item, seller }, i) => (
            <tr key={i} className="border-b border-line-divider">
              <td className="px-3 py-3 font-semibold">{item.title}</td>
              <td className="px-3 py-3 text-text-body">{seller}</td>
              <td className="px-3 py-3 text-text-body">{condition(item)}</td>
              <td className="px-3 py-3 text-center tabular-nums">
                <Count value={item.quantity} />
              </td>
              <td className="px-3 py-3 text-end font-semibold">
                <Price cents={item.priceCents * item.quantity} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-end">
        <Totals order={order} className="w-80" />
      </div>

      <p className="border-t border-line-divider pt-4 text-xs leading-[1.6] text-text-label">
        {t("note")}
      </p>
    </article>
  );
}

function Mobile({ order }: { order: Order }) {
  const t = useTranslations("Invoice");
  const condition = useConditionLabel();
  const { items, issued, street, city, email, n } = useInvoice(order);
  const small = "block text-[12.5px] leading-4 text-text-label";

  return (
    <div className="flex flex-col gap-3 md:hidden print:hidden">
      <section className={cn(mobileCard, "flex flex-col gap-3")}>
        <div className="flex items-center justify-between">
          <Logo />
          <PaidPill />
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-[13px]">
          <span>
            <span className={small}>{t("title")}</span>
            <b dir="ltr" className="tabular-nums">
              {order.invoiceNumber}
            </b>
          </span>
          <span>
            <span className={small}>{t("order")}</span>
            <b dir="ltr" className="tabular-nums">
              {order.number}
            </b>
          </span>
          <span>
            <span className={small}>{t("issued")}</span>
            <b>{issued}</b>
          </span>
          <span>
            <span className={small}>{t("total")}</span>
            <Price cents={order.totalCents} className="font-bold" />
          </span>
        </div>
      </section>

      <section className={cn(mobileCard, "flex flex-col gap-1 text-[13.5px] leading-5")}>
        <span className={cn(small, "mb-1")}>{t("billedTo")}</span>
        <b>{order.address.fullName}</b>
        <bdi>{[street, city].filter(Boolean).join(", ")}</bdi>
        {email && (
          <bdi dir="ltr" className="text-[12.5px] text-text-label rtl:text-end">
            {email}
          </bdi>
        )}
      </section>

      <section className={cn(mobileCard, "flex flex-col")}>
        <span className={cn(small, "mb-1.5")}>{t("itemsSold")}</span>
        {items.map(({ item, seller }, i) => (
          <div key={i} className="flex items-start gap-3 border-t border-line-divider py-2.5">
            <span className="min-w-0 flex-1 text-[13.5px]">
              <b className="block leading-4.75 font-semibold">{item.title}</b>
              <span className={small}>
                <bdi>{seller}</bdi> · {condition(item)} · {t("qty", { n: n(item.quantity) })}
              </span>
            </span>
            <Price cents={item.priceCents * item.quantity} className="text-sm font-bold" />
          </div>
        ))}
      </section>

      <Totals order={order} className={mobileCard} />

      <p className="px-2 text-center text-[12.5px] text-text-label">{t("noteShort")}</p>
    </div>
  );
}
