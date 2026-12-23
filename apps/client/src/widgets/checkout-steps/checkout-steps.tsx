import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment } from "react";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

const steps = ["cart", "address", "review", "payment"] as const;
const hrefs = {
  cart: "/cart",
  address: "/checkout/address",
  review: "/checkout/review",
  payment: "/checkout/payment",
};

/**
 * Cart, Address, Review, Payment (A v2 · Cart to Payment, M-Cart to M-Payment): done steps are a
 * red check that links back, the current step red, the rest grey. Inline beside the title on
 * desktop, a white card with lines between on mobile.
 */
export function CheckoutSteps({ current }: { current: (typeof steps)[number] }) {
  const t = useTranslations("Checkout");
  const locale = useLocale() as Locale;
  const at = steps.indexOf(current);
  return (
    <ol
      aria-label={t("steps")}
      className="flex items-start gap-0.5 rounded-[20px] bg-surface px-2.5 py-3 md:items-center md:gap-2.5 md:bg-transparent md:p-0 md:text-[13.5px]"
    >
      {steps.map((step, i) => {
        const on = i === at;
        const done = i < at;
        const inner = (
          <>
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full text-[12.5px] font-extrabold tabular-nums md:size-6.5 md:border md:text-xs md:font-bold",
                on || done
                  ? "bg-brand text-surface md:border-brand"
                  : "bg-soft text-text-label md:border-line-control md:bg-surface",
              )}
            >
              {done ? (
                <Check className="size-3.5" strokeWidth={3} aria-hidden />
              ) : (
                formatNumber(i + 1, locale)
              )}
            </span>
            <span className="text-[11.5px] leading-3.5 md:text-[13.5px] md:leading-normal">
              {t(step)}
            </span>
          </>
        );
        const item = cn(
          "flex min-w-11 flex-col items-center gap-1 md:flex-row md:gap-2",
          on && "font-extrabold text-ink md:font-bold",
          done && "font-semibold text-ink md:font-medium",
          !on && !done && "font-semibold text-text-label md:font-medium",
        );
        return (
          <Fragment key={step}>
            {i > 0 && (
              <li
                aria-hidden
                className={cn(
                  "mt-3.25 h-0.5 flex-1 rounded-full md:mt-0 md:h-px md:w-7 md:flex-none md:bg-line-strong",
                  i <= at ? "bg-brand" : "bg-line-control",
                )}
              />
            )}
            <li aria-current={on ? "step" : undefined} className="flex">
              {done ? (
                <Link
                  href={hrefs[step]}
                  aria-label={t("done", { step: t(step) })}
                  className={cn(item, "hover:text-brand")}
                >
                  {inner}
                </Link>
              ) : (
                <span className={item}>{inner}</span>
              )}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
