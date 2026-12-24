import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Price } from "@/components/price";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { HomeContent } from "@/modules/home/use-home";

const line = "flex justify-between gap-2";
const rule = "border-t border-dashed border-line-strong";

/** "Same phone, smaller receipt.": what a slide's product costs new and used. */
export function UsedBox({
  slide,
  className,
}: {
  slide?: HomeContent["slides"][number];
  className?: string;
}) {
  const t = useTranslations("Home");
  const tp = useTranslations("Product");
  const tags = slide?.priceTags ?? [];
  const fresh = tags.find((tag) => tag.condition === "new");
  const used = tags.findLast((tag) => tag.condition === "used");

  return (
    <Link
      href="/search?condition=used"
      className={cn(
        "flex items-center gap-4 rounded-[20px] bg-peach px-5 py-4.5 text-ink max-md:rounded-3xl max-md:py-5",
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="text-xs font-bold tracking-[.06em] text-peach-text uppercase max-md:text-[11px] rtl:tracking-normal">
          {t("usedEyebrow")}
        </span>
        <span className="text-[22px] leading-[1.15] font-extrabold tracking-[-0.03em] max-md:text-xl rtl:leading-normal rtl:tracking-normal">
          {t("usedTitle")}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold max-md:mt-0 max-md:text-[13.5px] max-md:font-bold">
          {t("browseUsed")}
          <ArrowRight className="size-4 rtl:-scale-x-100" strokeWidth={2} aria-hidden />
        </span>
      </span>
      {fresh && used?.grade && (
        <span
          aria-hidden
          className="w-34 flex-none rotate-3 drop-shadow-lg max-md:w-30 max-md:drop-shadow-none"
        >
          <span className="flex flex-col gap-1.75 rounded-t-[6px] bg-surface px-3 pt-3 pb-2.5 text-[11px] text-text-support">
            <span className="text-center font-bold tracking-[.08em] text-ink uppercase rtl:tracking-normal">
              {t("receipt")}
            </span>
            <span className={rule} />
            <span className={line}>
              {tp("grades.new")}
              <s>
                <Price cents={fresh.priceCents} />
              </s>
            </span>
            <span className={line}>
              {tp(`grades.${used.grade}`)}
              <Price cents={used.priceCents} className="font-bold text-ink" />
            </span>
            <span className={rule} />
            <span className={cn(line, "font-bold text-brand-text")}>
              {t("saved")}
              <Price cents={fresh.priceCents - used.priceCents} />
            </span>
          </span>
          {/* The torn edge */}
          <span className="block h-2 bg-[radial-gradient(circle_at_5px_0,var(--color-surface)_5px,transparent_5.5px)] bg-size-[10px_8px]" />
        </span>
      )}
    </Link>
  );
}
