import { RequireAuth } from "@/modules/auth/require-auth";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
