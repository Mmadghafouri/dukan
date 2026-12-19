import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Chip } from "@/ui/chip";
import { offersOf, withOption, type Condition, type Product, type Variant } from "./pick";

/** What the buyer picks: dots for colour, chips for the rest. Sold-out options stay pickable. */
export function Options({
  product: { axes, variants },
  variant,
  condition,
  onPick,
}: {
  product: Product;
  variant: Variant;
  condition: Condition;
  onPick: (variant: Variant) => void;
}) {
  const t = useTranslations("Product");
  return axes.map(({ key, label, options }) => {
    const isColour = key === "colour";
    return (
      <div key={key} role="group" aria-label={label} className="flex flex-col gap-2 md:gap-2.5">
        <span className="text-[13px] text-text-label">
          {label}
          {isColour && (
            <>
              {": "}
              <b className="text-ink">
                {options.find(({ value }) => value === variant.axes[key])?.label}
              </b>
            </>
          )}
        </span>
        <div
          className={cn(
            "flex gap-2 md:flex-wrap",
            isColour
              ? "flex-wrap md:gap-2.5"
              : "-mx-4 snap-x scroll-ps-4 [scrollbar-width:none] overflow-x-auto px-4 py-1 md:m-0 md:p-0",
          )}
        >
          {options.map(({ value, label: name }) => {
            const on = variant.axes[key] === value;
            const next = withOption(variants, variant, key, value, condition);
            const soldOut = !offersOf(next, condition).length;
            const pick = () => onPick(next);
            return isColour ? (
              <button
                key={value}
                type="button"
                aria-label={soldOut ? `${name}, ${t("soldOut")}` : name}
                aria-pressed={on}
                onClick={pick}
                className={cn(
                  "flex size-11 cursor-pointer items-center justify-center rounded-full transition-shadow duration-(--duration-fast) md:size-8.5",
                  on
                    ? "shadow-[inset_0_0_0_2px_var(--color-ink)] md:shadow-[0_0_0_2px_var(--color-surface),0_0_0_4px_var(--color-brand)]"
                    : "shadow-[inset_0_0_0_1px_var(--color-line-control)] md:shadow-none",
                )}
              >
                <span
                  // A colour the design has no dot for shows grey
                  style={{
                    background: `var(--color-swatch-${value.replaceAll("_", "-")}, var(--color-soft))`,
                  }}
                  className={cn(
                    "size-7.5 rounded-full shadow-[inset_0_0_0_1px_rgb(15_17_21/0.12)] md:size-full",
                    soldOut && "opacity-40",
                  )}
                />
              </button>
            ) : (
              <Chip
                key={value}
                pressed={on}
                onClick={pick}
                className={cn(
                  "h-11 snap-start max-md:h-11 md:h-9.5 md:rounded-sm md:px-3.5 md:text-[13.5px] md:aria-pressed:border-brand md:aria-pressed:bg-error-confirm md:aria-pressed:font-bold md:aria-pressed:text-brand-deep",
                  soldOut && "line-through",
                )}
              >
                {name}
                {soldOut && <span className="sr-only">, {t("soldOut")}</span>}
              </Chip>
            );
          })}
        </div>
      </div>
    );
  });
}
