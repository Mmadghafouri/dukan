"use client";

import { Heart } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { useSignInFirst } from "@/modules/auth/use-sign-in-first";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Input } from "@/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/ui/popover";
import { Sheet, SheetContent } from "@/ui/sheet";
import { notify } from "@/ui/toaster";
import { useCreateList, useLists, useToggleItem } from "./use-lists";

/** The heart fills red with a short pop when saved (UI kit, Motion in production). */
function HeartIcon({ saved, className }: { saved: boolean; className?: string }) {
  const still = useReducedMotion();
  return (
    <motion.span
      className="flex"
      initial={false}
      animate={saved && !still ? { scale: [1, 1.35, 1] } : { scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <Heart
        className={cn(
          "transition-colors duration-(--duration-fast)",
          saved && "fill-current",
          className,
        )}
        strokeWidth={1.8}
        aria-hidden
      />
    </motion.span>
  );
}

/** The product card's heart: saves to Favorites or takes it out (UI kit · Product-card heart). */
export function FavoriteHeart({ slug, className }: { slug: string; className?: string }) {
  const t = useTranslations("Engage");
  const signedIn = useSignInFirst();
  const { data: lists } = useLists();
  const toggle = useToggleItem();
  const favorites = lists?.find((l) => l.isDefault);
  const saved = !!favorites?.products.includes(slug);

  function press() {
    if (!signedIn() || !favorites) return;
    toggle.mutate(
      { list: favorites.id, product: slug, on: !saved },
      {
        onSuccess: () => !saved && notify.success(t("savedFavorites")),
        onError: () => notify.error(t("failed")),
      },
    );
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={t(saved ? "removeFavorite" : "saveFavorite")}
      onClick={press}
      className={cn(
        "group/heart pointer-events-auto absolute end-1 top-1 flex size-11 cursor-pointer items-center justify-center rounded-full focus-visible:shadow-none max-md:end-0.5 max-md:top-0.5",
        className,
      )}
    >
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-full bg-surface text-text-body transition-colors duration-(--duration-fast) ease-out group-hover/heart:bg-brand-tint group-hover/heart:text-brand group-focus-visible/heart:shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-ink)]",
          saved && "text-brand",
        )}
      >
        <HeartIcon saved={saved} className="size-4" />
      </span>
    </button>
  );
}

type Look = "gallery" | "button" | "header";

const triggerClass: Record<Look, string> = {
  gallery:
    "flex size-10 cursor-pointer items-center justify-center rounded-full bg-surface text-ink",
  button:
    "flex h-11.5 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-line-control bg-surface text-sm font-semibold text-ink transition-colors duration-(--duration-fast) hover:border-text-label",
  header: "relative flex size-11 flex-none items-center justify-center rounded-full bg-surface",
};

/**
 * The product page's heart and Add to a list: a popover on desktop (A v2 · Product page), the
 * Save to a list sheet on mobile (M-Product). Ticking a list saves at once.
 */
export function SaveToList({
  slug,
  look,
  className,
}: {
  slug: string;
  look: Look;
  className?: string;
}) {
  const t = useTranslations("Engage");
  const mobile = useMediaQuery("(max-width: 47.99rem)");
  const signedIn = useSignInFirst();
  const { data: lists } = useLists();
  const [open, setOpen] = useState(false);
  const count = lists?.filter((l) => l.products.includes(slug)).length ?? 0;
  const label = count ? t("savedTo", { count }) : t("addToList");

  const onOpenChange = (next: boolean) => {
    if (next && !signedIn()) return;
    setOpen(next);
  };
  const face = (
    <>
      <HeartIcon
        saved={count > 0}
        className={cn(
          look === "button" ? "size-4" : look === "gallery" ? "size-4.5" : "size-5",
          count && "text-brand",
        )}
      />
      {look === "button" && label}
    </>
  );
  const ariaLabel = look === "button" ? undefined : label;
  const picker = <Picker slug={slug} done={() => setOpen(false)} />;

  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <button
          type="button"
          aria-label={ariaLabel}
          aria-haspopup="dialog"
          onClick={() => onOpenChange(true)}
          className={cn(triggerClass[look], className)}
        >
          {face}
        </button>
        <SheetContent title={t("saveToList")}>{picker}</SheetContent>
      </Sheet>
    );
  }
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger aria-label={ariaLabel} className={cn(triggerClass[look], className)}>
        {face}
      </PopoverTrigger>
      <PopoverContent className="flex w-80 flex-col gap-3 p-3.5">
        <PopoverTitle className="text-sm font-bold">{t("saveToList")}</PopoverTitle>
        {picker}
      </PopoverContent>
    </Popover>
  );
}

function Picker({ slug, done }: { slug: string; done: () => void }) {
  const t = useTranslations("Engage");
  const locale = useLocale() as Locale;
  const { data: lists } = useLists();
  const toggle = useToggleItem();
  const create = useCreateList();
  const [name, setName] = useState("");

  function make() {
    const trimmed = name.trim();
    if (!trimmed || create.isPending) return;
    create.mutate(
      { name: trimmed, product: slug },
      {
        onSuccess: () => setName(""),
        onError: (err) =>
          notify.error(
            (err as { error?: { message?: string } } | undefined)?.error?.message ?? t("failed"),
          ),
      },
    );
  }

  return (
    <div className="flex flex-col gap-3 max-md:gap-0 max-md:pb-1">
      <ul className="flex flex-col gap-1 max-md:gap-0">
        {lists?.map((list) => {
          const on = list.products.includes(slug);
          return (
            <li key={list.id}>
              <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-[13.5px] text-text-body max-md:min-h-14 max-md:flex-row-reverse max-md:gap-3 max-md:border-b max-md:border-line-divider max-md:text-[15px] max-md:text-ink">
                <Checkbox
                  checked={on}
                  onCheckedChange={(checked) =>
                    toggle.mutate(
                      { list: list.id, product: slug, on: checked },
                      { onError: () => notify.error(t("failed")) },
                    )
                  }
                  className="max-md:rounded-full"
                />
                <span className="flex min-w-0 flex-1 items-center gap-2 max-md:flex-col max-md:items-start max-md:gap-0">
                  <span className="truncate max-md:font-bold">
                    {list.isDefault ? t("favorites") : list.name}
                  </span>
                  <span className="ms-auto text-xs whitespace-nowrap text-text-label tabular-nums max-md:ms-0 max-md:text-[12.5px]">
                    {t("items", { count: list.count, n: formatNumber(list.count, locale) })}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <form
        className="flex gap-2 border-t border-line-divider pt-3 max-md:border-0"
        onSubmit={(e) => {
          e.preventDefault();
          make();
        }}
      >
        <Input
          aria-label={t("newListName")}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("newList")}
          className="h-9.5 text-[13px] max-md:h-13"
        />
        <Button
          type="submit"
          variant="ink"
          aria-busy={create.isPending}
          className="h-9.5 rounded-sm px-3 text-[13px] max-md:h-13 max-md:rounded-lg max-md:bg-soft max-md:text-ink"
        >
          {t("create")}
        </Button>
      </form>
      <Button
        variant="soft"
        onClick={done}
        className="h-9.5 rounded-sm text-[13px] max-md:mt-3 max-md:h-13 max-md:rounded-lg max-md:bg-brand max-md:text-[15px] max-md:font-bold max-md:text-surface"
      >
        {t("done")}
      </Button>
    </div>
  );
}
