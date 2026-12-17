import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Vazirmatn } from "next/font/google";
import { Providers } from "@/lib/providers";
import "./globals.css";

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
  title: "Store App",
  description: "One catalog, many sellers, new and used offers.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${vazirmatn.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
