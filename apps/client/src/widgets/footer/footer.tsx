import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { Link } from "@/i18n/navigation";
import { type Preset, PRESETS } from "@/modules/catalog/presets";
import { LanguageSelect } from "./language-select";

type Column = { title: string; links: [label: string, href: string][] };

const chip =
  "flex h-7 items-center rounded-[6px] border border-line-control bg-surface px-2.5 text-[11.5px] font-bold text-ink";

// Footer (A v2 · Home): brand, three link columns, language and currency, then payments and legal.
// Columns stack under 768 px (PRD, responsive rules).
export function Footer() {
  const t = useTranslations("Footer");
  const tp = useTranslations("Presets");

  const columns: Column[] = [
    {
      title: t("shop"),
      links: [
        [t("allCategories"), "/categories"],
        ...(Object.keys(PRESETS) as Preset[]).map((preset): Column["links"][number] => [
          tp(preset),
          PRESETS[preset].path,
        ]),
      ],
    },
    {
      title: t("sell"),
      links: [
        [t("becomeSeller"), "/account/requests?sell=true"],
        [t("sellerPanel"), "/seller/dashboard"],
        [t("fees"), "/help#selling"],
        [t("sellerHelp"), "/help#selling"],
      ],
    },
    {
      title: t("help"),
      links: [
        [t("track"), "/account/orders"],
        [t("returns"), "/help#returns"],
        [t("shipping"), "/help#shipping"],
        [t("wallet"), "/account/wallet"],
        [t("contact"), "/help#contact"],
        [t("about"), "/about"],
      ],
    },
  ];

  return (
    <footer className="mt-6 border-t border-line-control bg-page text-[13px] text-text-support">
      <div className="mx-auto grid max-w-320 gap-7 px-4 pt-12 pb-7 md:grid-cols-12 md:px-8">
        <div className="flex flex-col gap-3.5 md:col-span-4">
          <Logo small className="self-start" />
          <p className="max-w-80 leading-relaxed">{t("tagline")}</p>
          {/* Store badges are part of the design; there is no app to link to yet */}
          <div className="flex gap-2">
            {[
              [t("appStoreTop"), "App Store"],
              [t("playTop"), "Google Play"],
            ].map(([top, name]) => (
              <span
                key={name}
                className="flex h-10 flex-col justify-center rounded-sm border border-line-control bg-surface px-3.5 leading-tight"
              >
                <span className="text-[10px]">{top}</span>
                <bdi className="text-[13px] font-bold text-ink">{name}</bdi>
              </span>
            ))}
          </div>
        </div>
        {columns.map((column) => (
          <nav
            key={column.title}
            aria-label={column.title}
            className="flex flex-col gap-2.5 md:col-span-2"
          >
            <h2 className="text-sm font-bold text-ink">{column.title}</h2>
            {column.links.map(([label, href]) => (
              <Link
                key={label}
                href={href}
                className="w-fit transition-colors duration-(--duration-fast) hover:text-brand"
              >
                {label}
              </Link>
            ))}
          </nav>
        ))}
        <div className="flex flex-col gap-2.5 md:col-span-2">
          <h2 className="text-sm font-bold text-ink">{t("language")}</h2>
          <Suspense fallback={<div className="h-11.5" />}>
            <LanguageSelect label={t("language")} />
          </Suspense>
          <h2 className="mt-1.5 text-sm font-bold text-ink">{t("currency")}</h2>
          <p>{t("usd")}</p>
        </div>
      </div>
      <div className="mx-auto flex max-w-320 flex-wrap items-center gap-4 border-t border-line-control px-4 pt-5 pb-8 md:px-8">
        <div className="flex flex-wrap gap-1.5">
          {["VISA", "Mastercard", t("wallet"), "MockGateway"].map((name) => (
            <span key={name} className={chip}>
              {name}
            </span>
          ))}
        </div>
        <p className="text-xs text-text-label md:ms-auto">
          {t("legal")} ·{" "}
          <Link href="/terms" className="text-text-support hover:text-brand">
            {t("terms")}
          </Link>{" "}
          ·{" "}
          <Link href="/privacy" className="text-text-support hover:text-brand">
            {t("privacy")}
          </Link>
        </p>
      </div>
    </footer>
  );
}
