"use client";

import { DirectionProvider } from "@base-ui/react/direction-provider";
import { isServer, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Suspense } from "react";
import { LiveUpdates } from "@/modules/notifications/live-updates";
import { ScrollTop } from "@/lib/scroll-top";
import { Toaster } from "@/ui/toaster";
import { NavProgress } from "@/widgets/nav-progress/nav-progress";

// A minute of freshness so data rendered on the server is not fetched again at once (TanStack SSR guide)
function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
}

let browserQueryClient: QueryClient | undefined;

// One client per request on the server; one for the whole visit in the browser, kept outside
// React state so a suspended first render does not throw it away.
function getQueryClient() {
  if (isServer) return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}

// reducedMotion="user": transform animations (like the button press) switch off when the device asks.
// DirectionProvider tells Base UI's menus, tabs and arrow keys about right-to-left.
export function Providers({ dir, children }: { dir: "ltr" | "rtl"; children: React.ReactNode }) {
  return (
    <QueryClientProvider client={getQueryClient()}>
      <DirectionProvider direction={dir}>
        <MotionConfig reducedMotion="user">
          <NuqsAdapter>{children}</NuqsAdapter>
          <Toaster />
          {/* Suspense: it reads the search params */}
          <Suspense>
            <NavProgress />
          </Suspense>
          <LiveUpdates />
          {/* Suspense: it reads the path */}
          <Suspense>
            <ScrollTop />
          </Suspense>
        </MotionConfig>
      </DirectionProvider>
    </QueryClientProvider>
  );
}
