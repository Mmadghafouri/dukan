"use client";

import { DirectionProvider } from "@base-ui/react/direction-provider";
import { MotionConfig } from "motion/react";
import { Toaster } from "@/ui/toaster";

// reducedMotion="user": transform animations (like the button press) switch off when the device asks.
// DirectionProvider tells Base UI's menus, tabs and arrow keys about right-to-left.
export function Providers({ dir, children }: { dir: "ltr" | "rtl"; children: React.ReactNode }) {
  return (
    <DirectionProvider direction={dir}>
      <MotionConfig reducedMotion="user">
        {children}
        <Toaster />
      </MotionConfig>
    </DirectionProvider>
  );
}
