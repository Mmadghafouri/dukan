"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const tones = {
  red: "bg-brand text-surface", // counts on the cart and bell
  ink: "bg-ink text-surface", // filter counts
  navy: "bg-navy-tint text-navy-text", // info labels such as Seller
} as const;

// Small round badge. Pops once each time its content changes, not on first render.
export function Badge({
  tone = "red",
  className,
  children,
}: {
  tone?: keyof typeof tones;
  className?: string;
  children: React.ReactNode;
}) {
  const [firstValue] = useState(String(children));
  const changed = String(children) !== firstValue;
  return (
    <motion.span
      key={String(children)}
      animate={changed ? { scale: [1.25, 1] } : undefined}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={cn(
        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold tabular-nums",
        tones[tone],
        className,
      )}
    >
      {children}
    </motion.span>
  );
}
