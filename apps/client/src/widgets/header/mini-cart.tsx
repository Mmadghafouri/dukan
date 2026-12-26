"use client";

import {
  ArrowRight,
  CloudOff,
  Minus,
  Pencil,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Count } from "@/components/count";
import { Price } from "@/components/price";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn, keepLatinEnd } from "@/lib/utils";
import { MINI_CART_TRIGGER, miniCart } from "@/modules/cart/add-to-cart";
import { CartCount } from "@/modules/cart/cart-count";
import { LineImage, useCheckoutHref, useConditionLabel } from "@/modules/cart/line-parts";
import { useCart, useCartAction } from "@/modules/cart/use-cart";
import { buttonVariants } from "@/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/ui/popover";

// The header's cart icon opens the mini-cart (A v2 · Product, mini-cart state): the lines with
// + and − (the desktop cart's stepper, smaller) and remove, the subtotal, Edit cart and Proceed to checkout; an empty state when nothing is left.
export function MiniCart() {
  const t = useTranslations("Cart");
  const locale = useLocale() as Locale;
  const { data: cart, isError, refetch } = useCart();
  const act = useCartAction();
  const condition = useConditionLabel();
  const checkout = useCheckoutHref();
  const lines = cart?.packages.flatMap((p) => p.items.map((line) => ({ line, store: p.store })));
  const count = cart?.count ?? 0;
  const close = () => miniCart.close();
  const step =
    "flex size-8 cursor-pointer items-center justify-center rounded-sm text-ink hover:bg-soft disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent";

  return (
    <Popover handle={miniCart}>
      <PopoverTrigger
        id={MINI_CART_TRIGGER}
        openOnHover
        delay={200}
        closeDelay={150}
        aria-label={t("label", { count, n: formatNumber(count, locale) })}
        className="relative flex size-11 cursor-pointer items-center justify-center rounded-md text-ink transition-colors duration-(--duration-fast) hover:bg-soft data-popup-open:bg-brand-tint data-popup-open:text-brand"
      >
        <ShoppingCart className="size-5.5" strokeWidth={1.8} aria-hidden />
        <CartCount count={count} className="end-0.5 top-1" />
      </PopoverTrigger>
      <PopoverContent sideOffset={10} className="w-98 overflow-hidden rounded-[18px] p-0">
        <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
          <div>
            <PopoverTitle className="text-base font-bold">{t("yours")}</PopoverTitle>
            <p className="mt-0.5 text-[12.5px] text-text-label">
              {lines?.length
                ? t("fromSellers", {
                    count,
                    n: formatNumber(count, locale),
                    sellers: cart!.packages.length,
                    s: formatNumber(cart!.packages.length, locale),
                  })
                : t("nothing")}
            </p>
          </div>
          {!!lines?.length && (
            <Link
              href="/cart"
              onClick={close}
              className="flex h-8 items-center gap-1.5 rounded-md bg-soft px-2.5 text-[12.5px] font-semibold hover:bg-line-control"
            >
              <Pencil className="size-3.5" strokeWidth={1.8} aria-hidden />
              {t("edit")}
            </Link>
          )}
        </div>
        <ul className="max-h-[50vh] overflow-y-auto">
          <AnimatePresence initial={false}>
            {lines?.map(({ line, store }) => (
              <motion.li
                key={line.offerId}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="overflow-hidden"
              >
                <div className="flex items-center gap-3 border-t border-line-divider px-4 py-3">
                  <LineImage line={line} className="size-14 rounded-md" />
                  <span className="min-w-0 flex-1">
                    <Link
                      href={`/p/${line.productSlug}`}
                      onClick={close}
                      className="block truncate text-[13.5px] font-semibold hover:text-brand"
                    >
                      {keepLatinEnd(line.title)}
                    </Link>
                    {/* The variant, so two offers of one product can be told apart */}
                    {line.options.length > 0 && (
                      <span className="mt-0.5 block truncate text-xs text-text-support">
                        {line.options.map((o) => o.value).join(" · ")}
                      </span>
                    )}
                    <span className="mt-0.75 block truncate text-xs text-text-label">
                      {condition(line)} · <bdi>{store.name}</bdi>
                      {!line.available &&
                        ` · ${t("qty", { n: formatNumber(line.quantity, locale) })}`}
                    </span>
                    {line.available ? (
                      <span className="mt-1.5 flex h-8 w-fit items-center rounded-sm border border-line-control">
                        <button
                          type="button"
                          aria-label={t("less", { name: line.title })}
                          disabled={line.quantity <= 1}
                          onClick={() =>
                            act.mutate({ kind: "quantity", line, quantity: line.quantity - 1 })
                          }
                          className={step}
                        >
                          <Minus className="size-3.5" strokeWidth={2} aria-hidden />
                        </button>
                        <b aria-live="polite" className="w-6 text-center text-[13px]">
                          <Count value={line.quantity} />
                        </b>
                        <button
                          type="button"
                          aria-label={t("more", { name: line.title })}
                          disabled={line.quantity >= line.stock}
                          onClick={() =>
                            act.mutate({ kind: "quantity", line, quantity: line.quantity + 1 })
                          }
                          className={step}
                        >
                          <Plus className="size-3.5" strokeWidth={2} aria-hidden />
                        </button>
                      </span>
                    ) : (
                      <span className="mt-0.75 block text-xs font-semibold text-error-text">
                        {t("unavailable")}
                      </span>
                    )}
                  </span>
                  <span className="flex flex-none flex-col items-end gap-1">
                    <Price
                      cents={line.priceCents * line.quantity}
                      className={cn(
                        "text-sm font-bold",
                        !line.available && "text-text-label line-through",
                      )}
                    />
                    <button
                      type="button"
                      aria-label={t("remove", { name: line.title })}
                      onClick={() => act.mutate({ kind: "remove", offerId: line.offerId })}
                      className="flex size-7 cursor-pointer items-center justify-center rounded-sm text-text-label hover:bg-soft hover:text-ink"
                    >
                      <Trash2 className="size-4" strokeWidth={1.8} aria-hidden />
                    </button>
                  </span>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {lines?.length ? (
          <div className="flex flex-col gap-3 border-t border-line-divider px-4 pt-3.5 pb-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold">{t("subtotal")}</span>
              <Price
                cents={cart!.itemsTotalCents}
                className="text-lg font-extrabold tracking-[-0.01em]"
              />
            </div>
            <p className="text-[12.5px] leading-[1.45] text-text-label">{t("atCheckout")}</p>
            <Link
              href={checkout}
              onClick={close}
              className={buttonVariants({ size: "52", className: "rounded-md text-[15px]" })}
            >
              {t("proceed")}
              <ArrowRight className="size-4.5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
            </Link>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 border-t border-line-divider px-4 py-7 text-center">
            <span className="flex size-11 items-center justify-center rounded-[14px] bg-soft text-text-body">
              {isError && !cart ? (
                <CloudOff className="size-5" strokeWidth={1.8} aria-hidden />
              ) : (
                <ShoppingBag className="size-5" strokeWidth={1.8} aria-hidden />
              )}
            </span>
            <b className="text-sm">{isError && !cart ? t("loadFailed") : t("empty")}</b>
            <button
              type="button"
              onClick={isError && !cart ? () => void refetch() : close}
              className={buttonVariants({ variant: "ink", size: "44", className: "mt-1" })}
            >
              {isError && !cart ? t("retry") : t("continue")}
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
