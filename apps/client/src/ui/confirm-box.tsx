"use client";

import { motion } from "motion/react";
import { Button } from "@/ui/button";

// Inline confirmation for destructive actions (cancel, reject, block, reset), used instead of a
// pop-up. Opens and closes its height: render it inside <AnimatePresence>.
export function ConfirmBox({
  title,
  text,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <div
        role="group"
        aria-label={title}
        className="flex flex-col gap-3 rounded-md border border-error-border bg-error-confirm p-3.5"
      >
        <p className="text-[13.5px] leading-normal">
          <b>{title}</b> {text}
        </p>
        <div className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-fit">
          <Button size="44" onClick={onConfirm}>
            {confirmLabel}
          </Button>
          <Button size="44" variant="white" onClick={onCancel}>
            {cancelLabel}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
