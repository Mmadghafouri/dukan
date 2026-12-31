"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { productQuery } from "@/modules/catalog/use-catalog";
import { notify } from "@/ui/toaster";
import {
  COMPARE_EVENT,
  COMPARE_KEY,
  readCompare,
  withItem,
  without,
  writeCompare,
  type CompareItem,
} from "./compare-list";

const NONE: CompareItem[] = [];
let kept: { raw: string | null; items: CompareItem[] } = { raw: null, items: NONE };

// The same array until the stored text changes, as useSyncExternalStore needs
function snapshot() {
  const raw = localStorage.getItem(COMPARE_KEY);
  if (raw !== kept.raw) kept = { raw, items: readCompare(raw) };
  return kept.items;
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(COMPARE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COMPARE_EVENT, onChange);
  };
}

/** The compare list on this device, and adding to it (with the reason when it can't). */
export function useCompare() {
  const t = useTranslations("Compare");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const items = useSyncExternalStore(subscribe, snapshot, () => NONE);
  const [pending, setPending] = useState<string | null>(null);

  // The product page's data says the product's type; it is cached for the compare page too
  async function add(slug: string, fresh = false) {
    setPending(slug);
    try {
      const product = await queryClient.fetchQuery(productQuery(locale, slug));
      if (!product) return;
      const item = {
        slug,
        title: product.title,
        image: product.images[0],
        type: product.productType,
      };
      const next = withItem(fresh ? [] : readCompare(), item);
      if (next.problem === "other_type") {
        notify.warning(t("otherType"), {
          description: t("otherTypeHint"),
          action: { label: t("startNew"), onClick: () => void add(slug, true) },
        });
      } else if (next.problem === "full") {
        notify.warning(t("full"), { description: t("fullHint") });
      } else {
        writeCompare(next.items);
      }
    } catch {
      notify.error(t("failed"));
    } finally {
      setPending(null);
    }
  }

  const has = (slug: string) => items.some((i) => i.slug === slug);
  const remove = (slug: string) => writeCompare(without(readCompare(), slug));
  return {
    items,
    has,
    pending,
    remove,
    clear: () => writeCompare([]),
    toggle: (slug: string) => (has(slug) ? remove(slug) : void add(slug)),
  };
}
