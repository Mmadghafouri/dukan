import { RequireAuth } from "@/modules/auth/require-auth";
import { AccountCrumbs } from "@/widgets/account-menu/account-crumbs";
import { AccountMenu } from "@/widgets/account-menu/account-menu";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <main className="mx-auto flex w-full max-w-320 flex-1 flex-col gap-5 px-8 pt-5 pb-16 max-md:px-5 max-md:pt-2 max-md:pb-8">
        <AccountCrumbs />
        <div className="flex items-start gap-6 max-md:flex-col max-md:items-stretch">
          <AccountMenu />
          <section className="flex min-w-0 flex-1 flex-col gap-5 max-md:gap-3">{children}</section>
        </div>
      </main>
    </RequireAuth>
  );
}
