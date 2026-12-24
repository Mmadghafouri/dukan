import { Suspense } from "react";
import { RequireAdmin } from "@/modules/admin/require-admin";
import { RequireAuth } from "@/modules/auth/require-auth";
import { AdminCrumbs, AdminMenu } from "@/widgets/admin-menu/admin-menu";

// The admin panel (A2-Admin frames): crumbs and the side menu beside each page on desktop; on
// mobile each page stands alone under the shared header (M-Admin frames).
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <RequireAuth>
        <RequireAdmin>
          <main className="mx-auto flex w-full max-w-320 flex-1 flex-col gap-5 px-8 pt-5 pb-16 max-md:px-5 max-md:pt-1 max-md:pb-8">
            <AdminCrumbs />
            <div className="flex items-start gap-6 max-md:flex-col max-md:items-stretch">
              <AdminMenu />
              <section className="flex min-w-0 flex-1 flex-col gap-5 max-md:w-full max-md:gap-3">
                {children}
              </section>
            </div>
          </main>
        </RequireAdmin>
      </RequireAuth>
    </Suspense>
  );
}
