"use client";

import { Popover } from "@base-ui/react/popover";
import { Check, Plus, ShoppingBag } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { useCartAction } from "./use-cart";

type Offer = { id: string; priceCents: number; stock: number };

/** Opens the header's mini-cart from anywhere; MiniCart's root and trigger use it. */
export const miniCart = Popover.createHandle();
export const MINI_CART_TRIGGER = "mini-cart-trigger";

// The header does not stick, so scroll up to where the mini-cart drops down
function showMiniCart() {
  window.scrollTo({ top: 0, behavior: "smooth" });
  miniCart.open(MINI_CART_TRIGGER);
}

/** True for about a second after a successful add, for the check (PRD, Motion). */
function useAdded() {
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(false), 1100);
    return () => clearTimeout(timer);
  }, [added]);
  return [added, () => setAdded(true)] as const;
}

/** The buy box's main button; it turns into a check for a second while the badge pops. */
export function AddToCartButton({ offer, className }: { offer: Offer; className?: string }) {
  const t = useTranslations("Cart");
  const act = useCartAction();
  const [added, markAdded] = useAdded();
  return (
    <Button
      size="52"
      aria-live="polite"
      onClick={() =>
        // A second press while the first is on its way would add it twice
        !act.isPending &&
        act.mutate(
          { kind: "add", offer },
          {
            onSuccess: () => {
              markAdded();
              showMiniCart();
            },
          },
        )
      }
      className={cn("text-[15px]", className)}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={added ? "added" : "add"}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          className="flex items-center gap-2"
        >
          {added ? (
            <>
              <Check className="size-5" strokeWidth={2.4} aria-hidden />
              {t("added")}
            </>
          ) : (
            <>
              <ShoppingBag className="size-5" strokeWidth={1.8} aria-hidden />
              {t("add")}
            </>
          )}
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}

/** The small add button on each of the other sellers' offers. */
export function AddOfferButton({ offer, seller }: { offer: Offer; seller: string }) {
  const t = useTranslations("Cart");
  const act = useCartAction();
  const [added, markAdded] = useAdded();
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      aria-label={added ? t("added") : t("addOffer", { seller })}
      onClick={() =>
        // A second press while the first is on its way would add it twice
        !act.isPending &&
        act.mutate(
          { kind: "add", offer },
          {
            onSuccess: () => {
              markAdded();
              // Phones have no header mini-cart; the badge pop is enough there
              if (window.matchMedia("(min-width: 48rem)").matches) showMiniCart();
            },
          },
        )
      }
      className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-sm border border-brand/30 bg-brand-tint text-brand transition-colors duration-(--duration-fast) hover:border-brand max-md:border-transparent md:size-8.5"
    >
      {added ? (
        <Check className="size-4.5" strokeWidth={2.4} aria-hidden />
      ) : (
        <Plus className="size-4.5" strokeWidth={2.2} aria-hidden />
      )}
    </motion.button>
  );
}

/** The small white Add to cart on a favorite list's card (A v2 · Favorite lists). */
export function AddCardButton({ offer, className }: { offer: Offer; className?: string }) {
  const t = useTranslations("Cart");
  const act = useCartAction();
  const [added, markAdded] = useAdded();
  return (
    <Button
      variant="white"
      aria-live="polite"
      onClick={() => !act.isPending && act.mutate({ kind: "add", offer }, { onSuccess: markAdded })}
      className={cn("h-9 px-3 text-[13px]", className)}
    >
      {added ? <Check className="size-4" strokeWidth={2.4} aria-hidden /> : null}
      {added ? t("added") : t("addToCart")}
    </Button>
  );
}
