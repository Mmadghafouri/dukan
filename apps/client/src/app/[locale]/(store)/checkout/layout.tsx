import { RequireAuth } from "@/modules/auth/require-auth";

// Checkout needs an account: a guest goes to Sign in and comes back here
export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
