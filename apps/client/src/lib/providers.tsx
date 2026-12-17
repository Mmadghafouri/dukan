"use client";

import { MotionConfig } from "motion/react";

// reducedMotion="user": transform animations (like the button press) switch off when the device asks
export function Providers({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
