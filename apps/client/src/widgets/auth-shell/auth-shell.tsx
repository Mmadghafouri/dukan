"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/logo";
import { Link } from "@/i18n/navigation";
import { LanguageMenu } from "@/widgets/header/language-menu";

// The full-screen frame of Sign in and Forgot password: top bar, a centred card (no card on
// mobile) and the small links. `mobileTop` is the phone's own top row.
export function AuthShell({
  mobileTop,
  children,
}: {
  mobileTop: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTranslations("SignIn");
  return (
    <main className="relative flex flex-1 flex-col overflow-hidden bg-page px-5 pt-4 pb-8 md:px-10 md:py-7">
      {/* Faint square grid that fades out towards the edges (desktop frame) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 max-md:hidden"
        style={{
          backgroundImage:
            "linear-gradient(to right, color-mix(in srgb, var(--color-ink) 7%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--color-ink) 7%, transparent) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          backgroundPosition: "center",
          maskImage: "radial-gradient(ellipse 70% 65% at 50% 48%, black 35%, transparent 90%)",
        }}
      />

      <div className="relative flex min-h-11 items-center justify-between gap-4 md:hidden">
        {mobileTop}
      </div>
      <div className="relative flex items-center justify-between gap-4 max-md:hidden">
        <Link href="/" aria-label={t("home")}>
          <Logo />
        </Link>
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex min-h-11 items-center gap-2 text-[13.5px] font-semibold text-text-support hover:text-brand"
          >
            <ChevronLeft className="size-4 rtl:rotate-180" strokeWidth={2} aria-hidden />
            {t("backToStore")}
          </Link>
          <LanguageMenu />
        </div>
      </div>

      <div className="relative flex flex-1 items-start justify-center pt-2 md:items-center md:py-12">
        <div className="flex w-full max-w-120 flex-col gap-4 md:gap-6 md:rounded-[20px] md:border md:border-line-card md:bg-surface md:p-10">
          {children}
        </div>
      </div>

      <nav className="relative flex justify-center gap-5 text-[12.5px] text-text-label max-md:hidden">
        <Link href="/terms" className="hover:text-brand">
          {t("termsLink")}
        </Link>
        <Link href="/privacy" className="hover:text-brand">
          {t("privacyLink")}
        </Link>
        <Link href="/help" className="hover:text-brand">
          {t("help")}
        </Link>
      </nav>
    </main>
  );
}
