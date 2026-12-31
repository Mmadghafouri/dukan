/** The products a shopper picked to compare, kept in local storage on this device. */
export type CompareItem = { slug: string; title: string; image?: string; type: string };

export const MAX_COMPARE = 4;
export const COMPARE_KEY = "dukan-compare";
// Local storage's own event only reaches other tabs; this one tells the tab that wrote
export const COMPARE_EVENT = "dukan-compare-change";

const isItem = (v: unknown): v is CompareItem => {
  const item = v as CompareItem;
  return typeof item?.slug === "string" && typeof item.title === "string" && !!item.type;
};

/** The saved products, at most 4; anything unreadable is dropped. */
export function readCompare(raw = localStorage.getItem(COMPARE_KEY)): CompareItem[] {
  try {
    const items: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(items) ? items.filter(isItem).slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

export function writeCompare(items: CompareItem[]) {
  if (items.length) localStorage.setItem(COMPARE_KEY, JSON.stringify(items));
  else localStorage.removeItem(COMPARE_KEY);
  window.dispatchEvent(new Event(COMPARE_EVENT));
}

/**
 * The list with the product added at the end. Only products of one type compare, and at most 4:
 * otherwise the list stays as it is and `problem` says why.
 */
export function withItem(
  items: CompareItem[],
  item: CompareItem,
): { items: CompareItem[]; problem?: "other_type" | "full" } {
  if (items.some((i) => i.slug === item.slug)) return { items };
  if (items[0] && items[0].type !== item.type) return { items, problem: "other_type" };
  if (items.length >= MAX_COMPARE) return { items, problem: "full" };
  return { items: [...items, item] };
}

export const without = (items: CompareItem[], slug: string) => items.filter((i) => i.slug !== slug);
