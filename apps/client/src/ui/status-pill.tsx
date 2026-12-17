import { cn } from "@/lib/utils";

const tones = {
  grey: "bg-pill-grey text-pill-grey-text",
  amber: "bg-pill-amber text-pill-amber-text",
  navy: "bg-pill-navy text-pill-navy-text",
  green: "bg-pill-green text-pill-green-text",
  red: "bg-pill-red text-pill-red-text",
} as const;

export type PillTone = keyof typeof tones;

// Every status from the PRD's Tokens table and its colour. Amber is only for waiting states.
export const statusTones = {
  paid: "grey",
  paused: "grey",
  notSent: "grey",
  ended: "grey",
  checking: "amber",
  pending: "amber",
  waitingForYou: "amber",
  inProgress: "amber",
  returnRequested: "amber",
  sending: "navy",
  scheduled: "navy",
  merged: "navy",
  delivered: "green",
  live: "green",
  approved: "green",
  active: "green",
  available: "green",
  paidOut: "green",
  cancelled: "red",
  refunded: "red",
  returned: "red",
  rejected: "red",
  reversed: "red",
  outOfStock: "red",
  blocked: "red",
} as const satisfies Record<string, PillTone>;

export type Status = keyof typeof statusTones;

// Status pill: always a word, never colour alone
export function StatusPill({
  status,
  tone,
  className,
  ...props
}: ({ status: Status; tone?: never } | { tone: PillTone; status?: never }) &
  React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-bold whitespace-nowrap max-md:text-[11.5px]",
        tones[status ? statusTones[status] : tone!],
        className,
      )}
      {...props}
    />
  );
}
