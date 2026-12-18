"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

// Radius 12 on desktop, 14 on mobile (PRD radius rules). Buttons stay enabled: forms check on press.
export const buttonVariants = cva(
  "inline-flex min-w-0 cursor-pointer items-center justify-center gap-2 rounded-md px-5 text-sm whitespace-nowrap transition-colors duration-(--duration-fast) ease-out max-md:rounded-lg [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        red: "bg-brand font-bold text-surface hover:bg-brand-deep",
        ink: "bg-ink font-semibold text-surface hover:bg-ink/85",
        soft: "bg-soft font-semibold text-ink hover:bg-line-control",
        // Mobile surfaces have no borders: the line stays for layout but turns transparent
        white:
          "border border-line-control bg-surface font-semibold text-ink hover:border-text-label max-md:border-transparent",
      },
      size: {
        "44": "h-11",
        "46": "h-11.5",
        "48": "h-12",
        "52": "h-13",
      },
    },
    defaultVariants: { variant: "red", size: "46" },
  },
);

type ButtonProps = HTMLMotionProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return (
    <motion.button
      type={type}
      whileTap={{ scale: 0.97 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
