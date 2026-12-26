"use client";

import {
  ArrowRight,
  Bookmark,
  CloudOff,
  LockKeyhole,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
} from "lucide-react";
import { useIsMutating } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Count } from "@/components/count";
import { Crumbs } from "@/components/crumbs";
import { Price } from "@/components/price";
import { formatNumber, formatPrice } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn, keepLatinEnd } from "@/lib/utils";
import { LineImage, useCheckoutHref, useConditionLabel } from "@/modules/cart/line-parts";
import {
  type CartLine,
  type CartView as Cart,
  useCart,
  useCartAction,
} from "@/modules/cart/use-cart";
import { Button, buttonVariants } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { listPage } from "@/views/product-list/product-list-view";
import { storeInitials } from "@/views/store/store-card";
import { CheckoutSteps } from "@/widgets/checkout-steps/checkout-steps";

/** True while a cart change is on its way: totals are the old ones until the server answers. */
const useSaving = () => useIsMutating({ mutationKey: ["cart"] }) > 0;
// Old totals fade while they wait; checkout waits for the new ones
const waiting = "transition-opacity duration-(--duration-fast)";

// Borderless 24 px cards on mobile, bordered 16 px cards on desktop (M-Cart, A v2 · Cart)
const card =
  "rounded-3xl bg-surface md:rounded-[16px] md:border md:border-line-card max-md:p-4 max-md:flex max-md:flex-col max-md:gap-3";
const textButton =
  "flex h-11 cursor-pointer items-center gap-1.5 text-[13.5px] font-bold text-text-support hover:text-ink md:h-8 md:text-[13px] md:font-semibold";
const fade = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, height: 0 },
  transition: { duration: 0.2, ease: "easeOut" },
} as const;

/** The cart (A v2 · Cart, M-Cart): one package per seller, Saved for later, the summary. */
export function CartView() {
  const t = useTranslations("Cart");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const { data: cart, isPending, isError, refetch } = useCart();
  const checkout = useCheckoutHref();
  const packages = cart?.packages.length ?? 0;
  const count = cart?.count ?? 0;
  const saving = useSaving();

  return (
    <main className={cn(listPage, "max-md:pb-24 md:gap-5")}>
      <Crumbs page={t("title")} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3.5">
        <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3 md:block">
          <h1 className="text-[22px] leading-7 font-extrabold tracking-[-0.02em] md:text-[30px] md:leading-9 rtl:tracking-normal">
            {t("title")}
          </h1>
          {cart && (
            <p className="text-[12.5px] text-text-label tabular-nums md:mt-1.5 md:text-sm">
              {count ? (
                <>
                  <span className="md:hidden">
                    {t("summaryShort", { count, n: n(count), packages, p: n(packages) })}
                  </span>
                  <span className="max-md:hidden">
                    {t("summary", { count, n: n(count), packages, p: n(packages) })}
                  </span>
                </>
              ) : (
                t("emptyShort")
              )}
            </p>
          )}
        </div>
        {!!count && (
          <div className="max-md:w-full">
            <CheckoutSteps current="cart" />
          </div>
        )}
      </div>

      {isError && !cart ? (
        <EmptyState
          icon={<CloudOff strokeWidth={1.8} aria-hidden />}
          title={t("loadFailed")}
          text={t("loadFailedText")}
          action={
            <Button variant="white" onClick={() => void refetch()} className="w-full md:w-auto">
              {t("retry")}
            </Button>
          }
          className="py-8 md:py-12"
        />
      ) : isPending || !cart ? (
        <CartSkeleton />
      ) : (
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-6">
          <div className="flex min-w-0 flex-1 flex-col gap-3 md:gap-4">
            {packages === 0 && (
              <EmptyState
                icon={<ShoppingBag strokeWidth={1.8} aria-hidden />}
                title={t("empty")}
                text={t("emptyText")}
                action={
                  <Link href="/" className={buttonVariants({ className: "w-full md:w-auto" })}>
                    {t("browse")}
                  </Link>
                }
                className="py-8 md:py-12"
              />
            )}
            <AnimatePresence initial={false}>
              {cart.packages.map((pkg, i) => (
                <motion.div key={pkg.store.slug} {...fade} className="overflow-hidden">
                  <PackageCard pkg={pkg} number={i + 1} freeFrom={cart.freeShippingFromCents} />
                </motion.div>
              ))}
            </AnimatePresence>
            {/* The summary sits under the packages on mobile and beside them on desktop */}
            {!!count && (
              <div className="md:hidden">
                <Summary cart={cart} />
              </div>
            )}
            {cart.saved.length > 0 && <Saved lines={cart.saved} />}
          </div>
          {!!count && (
            <aside className="flex flex-col gap-3 max-md:hidden md:sticky md:top-(--sticky-top) md:w-80 md:flex-none">
              <Summary cart={cart} checkout={checkout} />
              <div
                className={cn(card, "flex flex-col gap-2.5 px-5 py-4 text-[13px] text-text-body")}
              >
                <span className="flex items-center gap-2.5">
                  <Truck className="size-4 flex-none" strokeWidth={1.8} aria-hidden />
                  {t("freeFrom", { price: formatPrice(cart.freeShippingFromCents, locale) })}
                </span>
                <span className="flex items-center gap-2.5">
                  <RotateCcw className="size-4 flex-none" strokeWidth={1.8} aria-hidden />
                  {t("returns")}
                </span>
                <span className="flex items-center gap-2.5">
                  <LockKeyhole className="size-4 flex-none" strokeWidth={1.8} aria-hidden />
                  {t("secure")}
                </span>
              </div>
            </aside>
          )}
        </div>
      )}

      {!!count && (
        <div className="fixed inset-x-4 bottom-24.5 z-30 flex items-center gap-3 rounded-3xl bg-surface py-2 ps-4 pe-2 shadow-float md:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] text-text-label">
              {t("totalItems", { count, n: n(count) })}
            </span>
            <Price
              cents={cart!.totalCents}
              className={cn(waiting, "text-lg leading-5.5 font-extrabold", saving && "opacity-40")}
            />
          </span>
          <Link
            href={checkout}
            aria-disabled={saving}
            onClick={(e) => saving && e.preventDefault()}
            className={buttonVariants({ size: "52", className: "min-w-41 rounded-[16px]" })}
          >
            {t("checkout")}
            <ArrowRight className="size-4.5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
          </Link>
        </div>
      )}
    </main>
  );
}

function PackageCard({
  pkg,
  number,
  freeFrom,
}: {
  pkg: Cart["packages"][number];
  number: number;
  freeFrom: number;
}) {
  const t = useTranslations("Cart");
  const tp = useTranslations("ProductPage");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const saving = useSaving();
  const days = Math.max(...pkg.items.map((i) => i.handlingDays));
  const more = pkg.shippingCents > 0 ? freeFrom - pkg.itemsTotalCents : 0;
  const ships = days === 0 ? t("shipsToday") : tp("ships", { count: days, n: n(days) });

  return (
    <section aria-label={t("packageFrom", { seller: pkg.store.name })} className={card}>
      <div className="flex flex-wrap items-center gap-3 md:border-b md:border-line-divider md:px-5 md:py-4">
        <span
          aria-hidden
          className="flex size-10 flex-none items-center justify-center overflow-hidden rounded-[12px] bg-ink text-[12.5px] font-extrabold text-surface md:size-9.5 md:rounded-sm md:text-[13px]"
        >
          {pkg.store.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- Blob URLs; next/image needs remote patterns set first
            <img src={pkg.store.logo} alt="" className="size-full object-cover" />
          ) : (
            storeInitials(pkg.store.name)
          )}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[14.5px]">
            <bdi>{pkg.store.name}</bdi>
          </b>
          <span className="text-[12.5px] text-text-label">
            {t("package", { n: n(number) })} · {ships}
          </span>
        </span>
        <span
          className={cn(
            "flex items-center gap-1.5 rounded-full px-3 py-1.25 text-[12.5px] font-semibold max-md:hidden",
            more > 0 ? "bg-amber-tint text-amber-text" : "bg-success-tint text-success-text",
          )}
        >
          <Truck className="size-3.5" strokeWidth={1.8} aria-hidden />
          <span>
            {more > 0
              ? t.rich("addForFree", { price: () => <Price cents={more} /> })
              : t("freeShipping")}
          </span>
        </span>
      </div>
      <ul>
        <AnimatePresence initial={false}>
          {pkg.items.map((line) => (
            <motion.li key={line.offerId} {...fade} className="overflow-hidden">
              <LineRow line={line} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {/* Desktop: the package's figures in a row. Mobile: shipping, then how far from free. */}
      <div
        aria-busy={saving}
        className={cn(
          waiting,
          "flex flex-wrap justify-end gap-x-7 gap-y-1 px-5 py-3.5 text-[13.5px] text-text-support max-md:hidden",
          saving && "opacity-40",
        )}
      >
        <span>
          {t("items")} <Price cents={pkg.itemsTotalCents} className="font-bold text-ink" />
        </span>
        <span>
          {t("shipping")}{" "}
          {pkg.shippingCents ? (
            <Price cents={pkg.shippingCents} className="font-bold text-ink" />
          ) : (
            <b className="text-ink">{t("free")}</b>
          )}
        </span>
        <span>
          {t("packageSubtotal")}{" "}
          <Price cents={pkg.totalCents} className="text-[15px] font-bold text-ink" />
        </span>
      </div>
      <div className="flex flex-col gap-2 border-t border-line-divider pt-3 md:hidden">
        <div className="flex items-center justify-between text-sm text-text-support">
          <span>{t("shipping")}</span>
          {pkg.shippingCents ? (
            <Price cents={pkg.shippingCents} className="font-bold text-ink" />
          ) : (
            <b className="text-ink">{t("free")}</b>
          )}
        </div>
        {more > 0 && (
          <>
            <span className="text-[12.5px] text-text-support">
              {t.rich("addFromForFree", {
                price: () => <Price cents={more} className="font-bold text-ink" />,
                seller: pkg.store.name,
              })}
            </span>
            <span className="h-1.5 overflow-hidden rounded-full bg-line-divider">
              <motion.span
                className="block h-full rounded-full bg-success-text"
                animate={{ width: `${(pkg.itemsTotalCents / freeFrom) * 100}%` }}
                transition={{ duration: 0.25, ease: "easeOut" }}
              />
            </span>
          </>
        )}
      </div>
    </section>
  );
}

function LineRow({ line }: { line: CartLine }) {
  const t = useTranslations("Cart");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const act = useCartAction();
  const condition = useConditionLabel();
  const options = line.options.map((o) => o.value).join(" · ");
  const setQuantity = (quantity: number) => act.mutate({ kind: "quantity", line, quantity });
  const remove = () => act.mutate({ kind: "remove", offerId: line.offerId });
  const atMost = line.quantity >= line.stock;
  const flag = !line.available
    ? t("unavailable")
    : line.priceWasCents !== undefined
      ? t("priceChanged", { price: formatPrice(line.priceWasCents, locale) })
      : line.stockShort
        ? t("stockShort", { n: n(line.stock) })
        : undefined;
  const stepButton =
    "flex size-11 cursor-pointer items-center justify-center rounded-lg text-ink disabled:cursor-default disabled:opacity-35 md:size-10 md:rounded-sm";

  return (
    <div className="flex flex-col gap-2.5 border-t border-line-divider pt-3 md:flex-row md:flex-wrap md:gap-4 md:border-t-0 md:border-b md:px-5 md:py-4">
      <div className="flex min-w-0 flex-1 items-start gap-3 md:gap-4">
        <Link href={`/p/${line.productSlug}`} tabIndex={-1} aria-hidden className="flex-none">
          <LineImage line={line} className="size-19 rounded-lg md:size-24" />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-1 md:gap-1.5">
          <Link
            href={`/p/${line.productSlug}`}
            className="text-sm leading-4.75 font-semibold hover:text-brand md:text-[14.5px]"
          >
            {keepLatinEnd(line.title)}
          </Link>
          <span className="flex flex-wrap items-center gap-2 text-[12.5px] text-text-label">
            <span
              className={cn(
                "rounded-full px-2 py-0.75 text-[11.5px] font-bold max-md:hidden",
                line.grade ? "bg-navy-tint text-navy-text" : "bg-soft text-text-body",
              )}
            >
              {condition(line)}
            </span>
            <span className="md:hidden">
              {condition(line)}
              {options && " · "}
            </span>
            {options}
          </span>
          {flag && (
            <span className="self-start rounded-sm bg-amber-tint px-2.5 py-1 text-[12.5px] font-semibold text-amber-text">
              {flag}
            </span>
          )}
          <Price
            cents={line.priceCents * line.quantity}
            className="self-start text-base font-bold md:hidden"
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-3.5 max-md:hidden">
            {line.available && (
              <div className="flex h-10 items-center rounded-sm border border-line-control">
                <button
                  type="button"
                  aria-label={t("less", { name: line.title })}
                  disabled={line.quantity <= 1}
                  onClick={() => setQuantity(line.quantity - 1)}
                  className={stepButton}
                >
                  <Minus className="size-4" strokeWidth={1.8} aria-hidden />
                </button>
                <b aria-live="polite" className="w-7 text-center text-sm tabular-nums">
                  <Count value={line.quantity} />
                </b>
                <button
                  type="button"
                  aria-label={t("more", { name: line.title })}
                  disabled={atMost}
                  onClick={() => setQuantity(line.quantity + 1)}
                  className={stepButton}
                >
                  <Plus className="size-4" strokeWidth={1.8} aria-hidden />
                </button>
              </div>
            )}
            <SaveButton line={line} />
            <button
              type="button"
              aria-label={t("remove", { name: line.title })}
              onClick={remove}
              className={textButton}
            >
              <Trash2 className="size-3.75" strokeWidth={1.8} aria-hidden />
              {t("removeShort")}
            </button>
            {line.available && atMost && (
              <span className="text-xs text-text-label">
                {t("onlyStock", { n: n(line.stock) })}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="text-end max-md:hidden">
        <Price cents={line.priceCents * line.quantity} className="text-[19px] font-extrabold" />
        {line.quantity > 1 && (
          <p className="text-xs text-text-label">
            {t.rich("each", { price: () => <Price cents={line.priceCents} /> })}
          </p>
        )}
      </div>
      {/* Mobile: the grey stepper, whose minus becomes Remove at one, then Save for later */}
      <div className="flex items-center justify-between md:hidden">
        {line.available ? (
          <div className="flex h-11 items-center rounded-lg bg-soft">
            <button
              type="button"
              aria-label={
                line.quantity === 1
                  ? t("remove", { name: line.title })
                  : t("less", { name: line.title })
              }
              onClick={() => (line.quantity === 1 ? remove() : setQuantity(line.quantity - 1))}
              className={stepButton}
            >
              {line.quantity === 1 ? (
                <Trash2 className="size-4.5" strokeWidth={1.8} aria-hidden />
              ) : (
                <Minus className="size-4.5" strokeWidth={2.2} aria-hidden />
              )}
            </button>
            <b aria-live="polite" className="w-6 text-center tabular-nums">
              <Count value={line.quantity} />
            </b>
            <button
              type="button"
              aria-label={t("more", { name: line.title })}
              disabled={atMost}
              onClick={() => setQuantity(line.quantity + 1)}
              className={stepButton}
            >
              <Plus className="size-4.5" strokeWidth={2.2} aria-hidden />
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label={t("remove", { name: line.title })}
            onClick={remove}
            className={textButton}
          >
            <Trash2 className="size-4" strokeWidth={1.8} aria-hidden />
            {t("removeShort")}
          </button>
        )}
        <SaveButton line={line} />
      </div>
    </div>
  );
}

function SaveButton({ line }: { line: CartLine }) {
  const t = useTranslations("Cart");
  const act = useCartAction();
  return (
    <button
      type="button"
      aria-label={t("saveItem", { name: line.title })}
      onClick={() => act.mutate({ kind: "save", line, savedForLater: true })}
      className={textButton}
    >
      <Bookmark className="size-4 md:size-3.75" strokeWidth={1.8} aria-hidden />
      {t("saveForLater")}
    </button>
  );
}

function Saved({ lines }: { lines: CartLine[] }) {
  const t = useTranslations("Cart");
  const locale = useLocale() as Locale;
  const act = useCartAction();
  const condition = useConditionLabel();
  return (
    <section
      aria-labelledby="saved"
      className="mt-2 flex flex-col gap-2.5 md:mt-0 md:gap-3 md:rounded-[16px] md:border md:border-line-card md:bg-surface md:px-5 md:py-4"
    >
      <h2 id="saved" className="text-base font-extrabold md:text-xl md:tracking-[-0.02em]">
        {t("saved")}
        <span className="max-md:hidden"> · {formatNumber(lines.length, locale)}</span>
      </h2>
      <ul className="flex flex-col gap-2.5 md:gap-0">
        <AnimatePresence initial={false}>
          {lines.map((line) => (
            <motion.li key={line.offerId} {...fade} className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-surface py-2.5 ps-2.5 pe-3 md:gap-3.5 md:rounded-none md:border-t md:border-line-divider md:px-0 md:pt-3 md:pb-0">
                <LineImage line={line} className="size-15 rounded-lg md:size-16" />
                <div className="min-w-0 flex-1 md:basis-55">
                  <Link
                    href={`/p/${line.productSlug}`}
                    className="block truncate text-[13.5px] font-semibold hover:text-brand md:text-sm"
                  >
                    {keepLatinEnd(line.title)}
                  </Link>
                  <span className="text-[12.5px] text-text-label">
                    <Price cents={line.priceCents} className="md:hidden" />
                    <span className="md:hidden"> · </span>
                    <span className="max-md:hidden">{condition(line)} · </span>
                    <bdi>{line.storeName}</bdi>
                  </span>
                </div>
                <Price cents={line.priceCents} className="text-[15px] font-bold max-md:hidden" />
                <button
                  type="button"
                  disabled={!line.available}
                  onClick={() => act.mutate({ kind: "save", line, savedForLater: false })}
                  className="flex h-11 cursor-pointer items-center rounded-full bg-soft px-3.5 text-[13px] font-semibold text-text-body disabled:cursor-default disabled:opacity-50 md:h-8 md:bg-transparent md:px-0 md:font-bold md:text-brand"
                >
                  {line.available ? t("moveToCart") : t("unavailable")}
                </button>
                <button
                  type="button"
                  aria-label={t("remove", { name: line.title })}
                  onClick={() => act.mutate({ kind: "remove", offerId: line.offerId })}
                  className={cn(textButton, "max-md:hidden")}
                >
                  {t("removeShort")}
                </button>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function Summary({ cart, checkout }: { cart: Cart; checkout?: string }) {
  const t = useTranslations("Cart");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const packages = cart.packages.length;
  const saving = useSaving();
  const row = cn(waiting, "flex items-center justify-between gap-3", saving && "opacity-40");
  return (
    <div className={cn(card, "flex flex-col gap-3 text-[13.5px] text-text-support md:p-5")}>
      <h2 className="text-base font-extrabold text-ink md:font-bold">
        <span className="md:hidden">{t("summaryTitle")}</span>
        <span className="max-md:hidden">{t("orderSummary")}</span>
      </h2>
      <div className={row}>
        <span>{t("itemsCount", { n: n(cart.count) })}</span>
        <Price cents={cart.itemsTotalCents} className="font-bold text-ink" />
      </div>
      <div className={row}>
        <span>{t("shippingCount", { count: packages, n: n(packages) })}</span>
        {cart.shippingCents ? (
          <Price cents={cart.shippingCents} className="font-bold text-ink" />
        ) : (
          <b className="text-ink">{t("free")}</b>
        )}
      </div>
      <div className={cn(row, "items-baseline border-t border-line-divider pt-3")}>
        <b className="text-ink">{t("total")}</b>
        <Price
          cents={cart.totalCents}
          className="text-[22px] font-extrabold tracking-[-0.02em] text-ink md:text-[28px]"
        />
      </div>
      {checkout && (
        <Link
          href={checkout}
          aria-disabled={saving}
          onClick={(e) => saving && e.preventDefault()}
          className={buttonVariants({
            size: "52",
            className: cn("text-[15px]", saving && "cursor-wait opacity-60"),
          })}
        >
          {t("continueAddress")}
        </Link>
      )}
      <span className="flex items-center gap-2 text-[12.5px] text-text-label md:text-xs">
        <Tag className="size-4 flex-none md:hidden" strokeWidth={1.8} aria-hidden />
        {t("codeAtCheckout")}
      </span>
    </div>
  );
}

function CartSkeleton() {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-3 md:gap-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-56 rounded-3xl md:h-52 md:rounded-[16px]" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-3xl md:w-80 md:flex-none md:rounded-[16px]" />
    </div>
  );
}
