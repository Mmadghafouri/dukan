"use client";

import { Languages, Layers, PanelsTopLeft, RefreshCw, Truck, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Crumbs } from "@/components/crumbs";
import { IconCards } from "@/components/icon-cards";
import { Price } from "@/components/price";
import { formatNumber } from "@/i18n/format";
import { Link } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useProducts } from "@/modules/catalog/use-catalog";
import { useHome } from "@/modules/home/use-home";
import { buttonVariants } from "@/ui/button";

const FEATURES = {
  offers: Layers,
  used: RefreshCw,
  wallet: Wallet,
  panels: PanelsTopLeft,
  orders: Truck,
  languages: Languages,
};

const STACK = {
  client: ["Next.js", "TypeScript", "Tailwind CSS", "shadcn/ui", "TanStack Query", "Motion"],
  server: ["Express", "MongoDB Atlas", "Mongoose", "MockGateway", "Pusher", "Upstash QStash"],
  quality: ["Vitest", "Supertest", "Testing Library", "Playwright", "OpenAPI", "GitHub Actions"],
};

const card = "rounded-3xl bg-surface md:rounded-[20px] md:border md:border-line-card";
const heading = "text-lg font-extrabold tracking-[-0.02em] md:text-[22px] rtl:tracking-normal";

/** What Dukan is and how it is built (A v2 · About, M-About). */
export function AboutView() {
  const t = useTranslations("About");
  const locale = useLocale() as Locale;
  const { data } = useProducts({});
  const n = (value?: number) => (value === undefined ? "\u00a0" : formatNumber(value, locale));

  const figures = [
    { key: "products", value: n(data?.total) },
    { key: "sellers", value: n(data?.filters.store.length) },
    { key: "languages", value: n(routing.locales.length) },
    { key: "commission", value: formatNumber(0.05, locale, { style: "percent" }) },
  ] as const;

  return (
    <main className="mx-auto flex w-full max-w-320 flex-1 flex-col gap-3 overflow-x-clip px-5 pt-1 md:gap-7 md:px-8 md:pt-5 md:pb-10">
      <Crumbs page={t("title")} />
      <section
        className={cn(
          card,
          "grid items-center gap-4 p-5 md:gap-10 md:p-10 lg:grid-cols-[1.1fr_1fr]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-3 md:gap-3.5">
          <span className="text-[11.5px] font-extrabold tracking-[.08em] text-brand uppercase md:text-[12.5px] rtl:tracking-normal">
            {t("eyebrow")}
          </span>
          <h1 className="text-[26px] leading-[1.2] font-extrabold tracking-[-0.03em] md:text-[44px] md:leading-[1.14] rtl:leading-normal rtl:tracking-normal">
            {/* One line a sentence on desktop */}
            {t("heading")
              .split(/(?<=[.؟۔])\s+/)
              .map((line) => (
                <span key={line} className="md:block">
                  {line}{" "}
                </span>
              ))}
          </h1>
          <p className="max-w-130 text-[13.5px] leading-relaxed text-text-body md:text-[15.5px]">
            {t("intro")}
          </p>
          <Link href="/" className={cn(buttonVariants({ size: "48" }), "mt-1 md:self-start")}>
            {t("start")}
          </Link>
        </div>
        <Offers />
      </section>

      <section aria-label={t("numbers")}>
        <dl className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-4">
          {figures.map(({ key, value }) => (
            <div
              key={key}
              className={cn(card, "flex flex-col-reverse justify-end p-3.5 md:px-6 md:py-5.5")}
            >
              <dt className="text-[12.5px] text-text-label md:text-[13.5px]">{t(key)}</dt>
              <dd className="text-[22px] font-extrabold tabular-nums md:text-[32px] md:leading-tight">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-3 max-md:mt-2 md:gap-3.5">
        <div>
          <h2 className={heading}>{t("shows")}</h2>
          <p className="mt-1 text-sm text-text-label max-md:hidden">{t("showsText")}</p>
        </div>
        <IconCards
          className="md:grid-cols-2 lg:grid-cols-3"
          items={(Object.keys(FEATURES) as (keyof typeof FEATURES)[]).map((id) => ({
            id,
            Icon: FEATURES[id],
            title: t(`features.${id}.title`),
            text: t(`features.${id}.text`),
          }))}
        />
      </section>

      <section className="flex flex-col gap-3 max-md:mt-2 md:gap-5 md:rounded-[20px] md:border md:border-line-card md:bg-surface md:p-7">
        <div>
          <h2 className={heading}>{t("built")}</h2>
          <p className="mt-1 text-sm text-text-label max-md:hidden">{t("builtText")}</p>
        </div>
        <div className="grid gap-3.5 max-md:rounded-3xl max-md:bg-surface max-md:p-4 md:gap-6 lg:grid-cols-3">
          {(Object.keys(STACK) as (keyof typeof STACK)[]).map((part) => (
            <div
              key={part}
              className="flex flex-col gap-2 border-line-divider md:gap-3 lg:not-first:border-s lg:not-first:ps-6"
            >
              <h3 className="text-[11.5px] font-bold tracking-[.06em] text-text-label uppercase md:text-[13px] rtl:tracking-normal">
                {t(part)}
              </h3>
              <ul dir="ltr" className="flex flex-wrap gap-1.5 md:gap-2 rtl:justify-end">
                {STACK[part].map((name) => (
                  <li
                    key={name}
                    className="flex h-8 items-center rounded-full bg-soft px-3 text-[12.5px] font-semibold md:h-9 md:border md:border-line-control md:bg-surface md:text-[13px]"
                  >
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

const spots = ["end-[4%] top-[10%]", "start-0 top-[38%] md:start-[4%]", "end-[4%] bottom-[10%]"];

// One product with its prices in each state: the first slide of Home. It does not mirror.
function Offers() {
  const t = useTranslations("Product");
  const slide = useHome().data?.slides[0];
  return (
    <div aria-hidden dir="ltr" className="relative h-50 md:h-90">
      {/* Same as the Home hero: the whole photo at its own shape, no frame */}
      <span className="absolute start-1/2 top-1/2 flex size-44 -translate-1/2 items-center justify-center md:size-75">
        {slide?.product.image && (
          // eslint-disable-next-line @next/next/no-img-element -- data and Blob URLs; next/image needs remote patterns set first
          <img
            src={slide.product.image}
            alt=""
            className="max-h-full max-w-full rounded-2xl object-contain md:rounded-[28px]"
          />
        )}
      </span>
      {slide?.priceTags.slice(0, 3).map(({ priceCents, condition, grade }, i, tags) => (
        <span
          key={grade ?? condition}
          className={cn(
            "absolute flex flex-col rounded-md bg-surface px-2.5 py-1.5 shadow-float md:rounded-lg md:px-3.5 md:py-2.5",
            spots[i],
            i > 0 && i === tags.length - 1 && "bg-brand text-surface",
          )}
        >
          <Price cents={priceCents} className="text-[15px] font-bold md:text-lg" />
          <span dir="auto" className="text-[11px] opacity-80 md:text-xs">
            {t(`grades.${grade ?? "new"}`)}
          </span>
        </span>
      ))}
    </div>
  );
}
