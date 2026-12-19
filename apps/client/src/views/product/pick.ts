import type { components } from "@/lib/api-types";

export type Product = components["schemas"]["Product"];
export type Variant = Product["variants"][number];
export type Offer = components["schemas"]["Offer"];
export type Condition = "new" | "used";

/** The offers a buyer can choose, cheapest first. */
export const offersOf = (variant: Variant | undefined, condition: Condition) =>
  variant?.[condition].filter((offer) => offer.stock > 0) ?? [];

/** The variant with the lowest price in stock, the one the product's card shows. */
export function cheapest(variants: Variant[], condition: Condition) {
  const price = (variant: Variant) => offersOf(variant, condition)[0]?.priceCents ?? Infinity;
  const low = Math.min(...variants.map(price));
  return low < Infinity ? variants.find((variant) => price(variant) === low) : undefined;
}

/**
 * The variant that has the option and keeps most of the other picks, one in stock if there is a
 * choice. Not every combination exists, so a pick can change another one.
 */
export function withOption(
  variants: Variant[],
  current: Variant,
  key: string,
  value: string,
  condition: Condition,
) {
  const score = (variant: Variant) =>
    Object.entries(current.axes).filter(([k, v]) => k !== key && variant.axes[k] === v).length +
    (offersOf(variant, condition).length ? 0.5 : 0);
  return variants
    .filter((variant) => variant.axes[key] === value)
    .reduce((best, variant) => (score(variant) > score(best) ? variant : best));
}
