import { Dock } from "@/widgets/dock/dock";
import { Footer } from "@/widgets/footer/footer";
import { Header } from "@/widgets/header/header";
import { MobileHeader } from "@/widgets/header/mobile-header";

// Store chrome for every page except full-screen ones like Sign in
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    // 98 px under 768: the dock (66) plus 16 above and below it never covers the page's end
    <div className="flex flex-1 flex-col max-md:pb-24.5">
      {/* Under 768 px the mobile header and dock replace the desktop header */}
      <div className="max-md:hidden">
        <Header />
      </div>
      <MobileHeader />
      {children}
      <Footer />
      <Dock />
    </div>
  );
}
