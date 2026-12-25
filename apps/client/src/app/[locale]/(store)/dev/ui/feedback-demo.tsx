"use client";

import { Heart, Package } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ConfirmBox } from "@/ui/confirm-box";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { StatusPill, statusTones, type Status } from "@/ui/status-pill";
import { notify } from "@/ui/toaster";

const label = "text-xs font-bold tracking-wider text-text-label uppercase";

// English labels for the demo; real screens take them from the messages
const statusLabels: Record<Status, string> = {
  paid: "Paid",
  paused: "Paused",
  notSent: "Not sent",
  ended: "Ended",
  checking: "Checking",
  pending: "Pending",
  waitingForYou: "Waiting for you",
  inProgress: "In progress",
  returnRequested: "Return requested",
  sending: "Sending",
  scheduled: "Scheduled",
  merged: "Merged",
  delivered: "Delivered",
  live: "Live",
  approved: "Approved",
  active: "Active",
  available: "Available",
  paidOut: "Paid out",
  cancelled: "Cancelled",
  refunded: "Refunded",
  returned: "Returned",
  rejected: "Rejected",
  reversed: "Reversed",
  outOfStock: "Out of stock",
  blocked: "Blocked",
};

export function FeedbackDemo() {
  const [cart, setCart] = useState(3);
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <span className={label}>Status pills</span>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(statusTones) as Status[]).map((s) => (
            <StatusPill key={s} status={s}>
              {statusLabels[s]}
            </StatusPill>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <span className={label}>Badges</span>
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="white" size="44" onClick={() => setCart((c) => c + 1)}>
            Cart <Badge>{cart}</Badge>
          </Button>
          <Badge tone="ink">4</Badge>
          <Badge tone="navy" className="px-2">
            Seller
          </Badge>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <span className={label}>Toasts</span>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="white"
            size="44"
            onClick={() =>
              notify.success("Added to cart", {
                description: "Nova X12 Pro, 256 GB · TechHaus",
                action: { label: "View cart", onClick: () => {} },
              })
            }
          >
            Success
          </Button>
          <Button
            variant="white"
            size="44"
            onClick={() =>
              notify.info("Saved to Favorites", {
                description: "In your list “Phones to compare”",
                action: { label: "Change list", onClick: () => {} },
              })
            }
          >
            Info
          </Button>
          <Button
            variant="white"
            size="44"
            onClick={() =>
              notify.warning("Demo mode", {
                description: "Card payments run in MockGateway test mode.",
              })
            }
          >
            Warning
          </Button>
          <Button
            variant="white"
            size="44"
            onClick={() =>
              notify.error("Couldn’t update your cart", {
                description: "Check your connection and try again.",
                action: { label: "Retry", onClick: () => {} },
              })
            }
          >
            Error (stays)
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <span className={label}>Skeleton</span>
        <div
          className="grid grid-cols-2 gap-4 sm:grid-cols-4"
          aria-busy="true"
          aria-label="Loading products"
        >
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="flex flex-col gap-2 rounded-lg bg-surface p-3 md:border md:border-line-card"
            >
              <Skeleton className="aspect-4/5 rounded-xl" />
              <Skeleton className="h-2.5 w-1/3" />
              <Skeleton className="h-3 w-11/12" />
              <Skeleton className="h-3 w-3/5" />
              <Skeleton className="h-4.5 w-1/3 rounded-[8px]" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <span className={label}>Empty states</span>
        <div className="grid gap-4 rounded-lg bg-page p-4 sm:grid-cols-2">
          <EmptyState
            icon={<Heart strokeWidth={1.8} aria-hidden />}
            title="No favorite lists yet"
            text="Tap the heart on any product to save it here."
            action={<Button>Browse products</Button>}
          />
          <EmptyState
            icon={<Package strokeWidth={1.8} aria-hidden />}
            title="No orders match"
            text="Try another status or search."
            action={
              <Button variant="white" size="44">
                Clear filters
              </Button>
            }
          />
        </div>
      </div>

      <div className="flex max-w-xl flex-col gap-3">
        <span className={label}>Inline confirmation</span>
        <Button
          variant="white"
          size="44"
          className="self-start"
          onClick={() => setConfirming(true)}
        >
          Cancel package
        </Button>
        <AnimatePresence initial={false}>
          {confirming && (
            <ConfirmBox
              title="Cancel this package?"
              text="Its price goes back to your wallet at once. The other packages are not affected."
              confirmLabel="Yes, cancel package"
              cancelLabel="Keep it"
              onConfirm={() => setConfirming(false)}
              onCancel={() => setConfirming(false)}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
