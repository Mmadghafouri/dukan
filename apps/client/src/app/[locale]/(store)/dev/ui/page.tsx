import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, formatNumber, formatPrice } from "@/i18n/format";
import type { Locale } from "@/i18n/routing";
import { Button } from "@/ui/button";
import { ControlsDemo } from "./controls-demo";
import { FeedbackDemo } from "./feedback-demo";
import { FieldsDemo } from "./fields-demo";
import { OverlaysDemo } from "./overlays-demo";
import { ProductsDemo } from "./products-demo";

export const metadata: Metadata = { title: "UI kit · Dukan" };

const variants = [
  { variant: "red", label: "Add to cart" },
  { variant: "ink", label: "Top up" },
  { variant: "soft", label: "Cancel" },
  { variant: "white", label: "Compare offers" },
] as const;

const sizes = ["44", "46", "48", "52"] as const;

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-5 rounded-xl bg-surface p-5 md:border md:border-line-card md:p-6"
    >
      <h2 id={id} className="text-lg font-extrabold">
        {title}
      </h2>
      {children}
    </section>
  );
}

const label = "text-xs font-bold tracking-wider text-text-label uppercase";

export default async function DevUiPage() {
  const t = await getTranslations("DevUi");
  const locale = (await getLocale()) as Locale;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-8 md:px-8 md:py-12">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[22px] font-extrabold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-sm text-text-support">{t("subtitle")}</p>
      </header>

      <Section id="h-format" title={t("formatting")}>
        {/* Demo data from the PRD: order SA-10482, wallet before and after checkout */}
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
          {[
            ["Order SA-10482", formatPrice(109699, locale)],
            ["Wallet before checkout", formatPrice(49850, locale)],
            ["Wallet after checkout", formatPrice(24850, locale)],
            ["Ratings", formatNumber(2316, locale)],
            ["Date", formatDate("2026-12-17", locale)],
          ].map(([k, v]) => (
            <div key={k} className="flex min-w-0 flex-col gap-1">
              <dt className={label}>{k}</dt>
              <dd className="text-base font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="h-buttons" title={t("buttons")}>
        {variants.map(({ variant, label: text }) => (
          <div key={variant} className="flex flex-col gap-2.5">
            <span className={label}>{variant}</span>
            {/* Soft grey sits on white cards in real screens, so show it there */}
            <div
              className={`flex flex-wrap items-end gap-3 rounded-lg p-4 md:p-5 ${variant === "soft" ? "border border-line-card bg-surface" : "bg-page"}`}
            >
              {sizes.map((size) => (
                <Button key={size} variant={variant} size={size}>
                  {text} · {size}
                </Button>
              ))}
            </div>
          </div>
        ))}
        <div className="flex flex-col gap-2.5">
          <span className={label}>On ink</span>
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-ink p-4 md:p-5">
            <Button variant="white" size="44">
              Top up
            </Button>
            <Button variant="red" size="44">
              Add to cart
            </Button>
          </div>
        </div>
      </Section>

      <Section id="h-products" title={t("products")}>
        <ProductsDemo />
      </Section>

      <Section id="h-fields" title={t("fields")}>
        <FieldsDemo />
      </Section>

      <Section id="h-selection" title={t("selection")}>
        <ControlsDemo />
      </Section>

      <Section id="h-overlays" title={t("overlays")}>
        <OverlaysDemo />
      </Section>

      <Section id="h-feedback" title={t("feedback")}>
        <FeedbackDemo />
      </Section>
    </main>
  );
}
