import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Vazirmatn } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { rtlLocales, routing, type Locale } from "@/i18n/routing";
import { Providers } from "@/lib/providers";
import { Footer } from "@/widgets/footer/footer";
import { Header } from "@/widgets/header/header";
import "../globals.css";

// Variable fonts: one file covers weights 400 to 800
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

// Right-to-left stand-in until the Yekan Bakh files arrive; not preloaded on English pages
const vazirmatn = Vazirmatn({
  variable: "--font-vazirmatn",
  subsets: ["arabic", "latin"],
  preload: false,
});

export const metadata: Metadata = {
  title: "Dukan",
  description: "One catalog, many sellers, new and used offers.",
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = (await getLocale()) as Locale;
  const dir = rtlLocales.includes(locale) ? "rtl" : "ltr";
  return (
    <html
      lang={locale}
      dir={dir}
      className={`${jakarta.variable} ${vazirmatn.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <Providers dir={dir}>
            <Header />
            {children}
            <Footer />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
