import { Suspense } from "react";
import { RequireAuth } from "@/modules/auth/require-auth";
import { RequireSeller } from "@/modules/seller/require-seller";
import { SellerCrumbs, SellerMenu } from "@/widgets/seller-menu/seller-menu";

// The seller panel (A v2 · Seller dashboard): crumbs and the side menu beside each page on
// desktop; on mobile each page stands alone under the shared header.
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <RequireAuth>
        <RequireSeller>
          <main className="mx-auto flex w-full max-w-320 flex-1 flex-col gap-5 px-8 pt-5 pb-16 max-md:px-5 max-md:pt-1 max-md:pb-8">
            <SellerCrumbs />
            <div className="flex items-start gap-6 max-md:flex-col max-md:items-stretch">
              <SellerMenu />
              <section className="flex min-w-0 flex-1 flex-col gap-5 max-md:w-full max-md:gap-3">
                {children}
              </section>
            </div>
          </main>
        </RequireSeller>
      </RequireAuth>
    </Suspense>
  );
}
