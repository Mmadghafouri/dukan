"use client";

import { ArrowRight, Check, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Count } from "@/components/count";
import { Price } from "@/components/price";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { lineOf, useCart, useCartAction } from "@/modules/cart/use-cart";
import { Button, buttonVariants } from "@/ui/button";
import { Sheet, SheetClose, SheetContent } from "@/ui/sheet";
import type { Offer } from "./pick";

type Flight = { x: number; y: number; dx: number; dy: number };

const center = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/**
 * Mobile buy bar above the dock (M-Product): price and seller, then Add to cart. Adding sends a
 * small copy of the product flying into the dock's Cart, whose badge pops, then opens the Added
 * sheet; the bar then shows "In your cart" with the quantity stepper (M-Product-Added).
 */
export function BuyBar({ offer, title, image }: { offer: Offer; title: string; image?: string }) {
  const t = useTranslations("Cart");
  const tp = useTranslations("ProductPage");
  const locale = useLocale() as Locale;
  const n = (value: number) => formatNumber(value, locale);
  const still = useReducedMotion();
  const { data: cart } = useCart();
  const act = useCartAction();
  const line = lineOf(cart, offer.id);
  const button = useRef<HTMLButtonElement>(null);
  const [flight, setFlight] = useState<Flight>();
  const [added, setAdded] = useState(false);
  // isPending is still false for the second click of a double click
  const busy = useRef(false);

  function add() {
    if (busy.current) return;
    busy.current = true;
    const dock = document.getElementById("dock-cart");
    // The flight runs while the request does; the sheet waits for both
    if (!still && dock && button.current) {
      const from = center(button.current);
      const to = center(dock);
      setFlight({ x: from.x, y: from.y, dx: to.x - from.x, dy: to.y - from.y });
    }
    act.mutate(
      { kind: "add", offer },
      { onSuccess: () => setAdded(true), onSettled: () => void (busy.current = false) },
    );
  }
  const setQuantity = (quantity: number) =>
    line &&
    act.mutate(
      quantity < 1
        ? { kind: "remove", offerId: line.offerId }
        : { kind: "quantity", line, quantity },
    );
  const ships = tp("ships", { count: offer.handlingDays, n: n(offer.handlingDays) });

  return (
    <>
      <div
        role="region"
        aria-label={t("buy")}
        className="fixed inset-x-4 bottom-24.5 z-30 flex items-center gap-3 rounded-3xl bg-surface py-2 ps-4 pe-2 shadow-float md:hidden"
      >
        <span className="min-w-0 flex-1">
          <Price cents={offer.priceCents} className="text-lg leading-5.5 font-extrabold" />
          <span className="block truncate text-[12.5px] text-text-label">
            <bdi>{offer.store.name}</bdi> · {ships}
          </span>
        </span>
        {line ? (
          <div className="flex min-w-41 items-center justify-end gap-2.5">
            <span className="text-end text-[12.5px] leading-3.75 font-bold text-success-text">
              {t("inYourCart")}
            </span>
            <div className="flex h-11 items-center rounded-lg bg-soft">
              <button
                type="button"
                aria-label={line.quantity === 1 ? t("removeFromCart") : t("removeOne")}
                onClick={() => setQuantity(line.quantity - 1)}
                className="flex size-11 cursor-pointer items-center justify-center rounded-lg"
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
                aria-label={t("addOne")}
                disabled={line.quantity >= line.stock}
                onClick={() => setQuantity(line.quantity + 1)}
                className="flex size-11 cursor-pointer items-center justify-center rounded-lg disabled:cursor-default disabled:opacity-35"
              >
                <Plus className="size-4.5" strokeWidth={2.2} aria-hidden />
              </button>
            </div>
          </div>
        ) : (
          <Button
            ref={button}
            size="52"
            onClick={add}
            className="min-w-41 rounded-[16px] text-[15px]"
          >
            <ShoppingBag className="size-5" strokeWidth={1.8} aria-hidden />
            {t("add")}
          </Button>
        )}
      </div>

      {flight &&
        createPortal(
          <motion.span
            aria-hidden
            initial={{ x: flight.x - 22, y: flight.y - 22, scale: 1 }}
            animate={{ x: flight.x - 22 + flight.dx, y: flight.y - 22 + flight.dy, scale: 0.45 }}
            transition={{ duration: 0.6, ease: [0.5, 0, 0.75, 0] }}
            onAnimationComplete={() => setFlight(undefined)}
            // Screen coordinates, so the physical left edge in both directions
            className="pointer-events-none fixed top-0 left-0 z-50 flex size-11 items-center justify-center overflow-hidden rounded-[14px] bg-surface shadow-float"
          >
            {image && (
              // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
              <img src={image} alt="" className="size-full bg-page object-contain p-1" />
            )}
          </motion.span>,
          document.body,
        )}

      <Sheet open={added && !flight} onOpenChange={(open) => !open && setAdded(false)}>
        <SheetContent
          title={t("addedTitle")}
          description={t("inCartCount", { count: cart?.count ?? 0, n: n(cart?.count ?? 0) })}
          icon={
            <span className="flex size-11 flex-none items-center justify-center rounded-[14px] bg-success-tint text-success-text">
              <Check className="size-5" strokeWidth={2.4} aria-hidden />
            </span>
          }
        >
          <div className="flex flex-col gap-3.5 pt-1.5 pb-1">
            <div className="flex items-center gap-3 rounded-[18px] bg-page p-2">
              <span className="flex size-16 flex-none items-center justify-center overflow-hidden rounded-[10px] bg-surface">
                {image && (
                  // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
                  <img src={image} alt="" className="size-full object-contain p-1" />
                )}
              </span>
              <span className="min-w-0 flex-1 text-[13px]">
                <b className="block text-sm leading-4.75">{title}</b>
                <span className="text-text-label">
                  <bdi>{offer.store.name}</bdi> · {t("qty", { n: n(line?.quantity ?? 1) })}
                </span>
              </span>
              <Price cents={offer.priceCents} className="pe-1.5 text-[15px] font-bold" />
            </div>
            <div className="flex items-center justify-between text-sm text-text-support">
              <span>{t("cartTotal")}</span>
              <Price cents={cart?.totalCents ?? 0} className="text-[17px] font-bold text-ink" />
            </div>
            <Link href="/cart" className={buttonVariants({ size: "52" })}>
              {t("goToCart")}
              <ArrowRight className="size-4.5 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
            </Link>
            <SheetClose className={buttonVariants({ variant: "soft", size: "52" })}>
              {t("continue")}
            </SheetClose>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
