import { Suspense } from "react";
import { CompareTray } from "@/modules/compare/compare-tray";
import { Dock } from "@/widgets/dock/dock";
import { Footer } from "@/widgets/footer/footer";
import { Header } from "@/widgets/header/header";
import { MobileHeader } from "@/widgets/header/mobile-header";

// Store chrome for every page except full-screen ones like Sign in. On pages with a [param], parts
// that ask which page is open are not in the prerendered shell; Suspense lets them follow it.
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    // 98 px under 768: the dock (66) plus 16 above and below it never covers the page's end
    <div className="flex flex-1 flex-col max-md:pb-24.5">
      {/* Under 768 px the mobile header and dock replace the desktop header. display: contents
          lets its main row stick for the whole page. */}
      <div className="max-md:hidden md:contents">
        <Header />
      </div>
      <Suspense fallback={<div className="h-17 md:hidden" />}>
        <MobileHeader />
      </Suspense>
      {children}
      <Footer />
      <Suspense>
        <Dock />
        <CompareTray />
      </Suspense>
    </div>
  );
}
