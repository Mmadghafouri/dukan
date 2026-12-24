"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Count } from "@/components/count";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useSignInFirst } from "@/modules/auth/use-sign-in-first";
import { notify } from "@/ui/toaster";

export type Votes = { likes: number; dislikes: number; myVote?: "like" | "dislike" };
type Kind = "review" | "question" | "answer";
type Value = "like" | "dislike" | "none";

/** Small vote button: a 30 px outlined box on desktop, a borderless 44 px one on mobile. */
export const voteClass =
  "flex h-7.5 cursor-pointer items-center gap-1.5 rounded-[8px] border border-line-control bg-surface px-2.5 text-[12.5px] text-text-support transition-colors duration-(--duration-fast) ease-out hover:border-text-label max-md:h-11 max-md:border-0 max-md:bg-transparent max-md:px-1.5 max-md:text-[13.5px] max-md:font-bold";

/** The thumb fills when pressed; fill starts transparent so it can fade in. */
const thumbClass =
  "size-3.5 fill-transparent transition-[fill] duration-300 ease-out group-aria-pressed:fill-current motion-reduce:transition-none";

async function send(kind: Kind, id: string, value: Value) {
  const body = { value };
  const params = { path: { id } };
  const { data, error } =
    kind === "review"
      ? await api.PUT("/api/reviews/{id}/vote", { params, body })
      : kind === "question"
        ? await api.PUT("/api/questions/{id}/vote", { params, body })
        : await api.PUT("/api/questions/answers/{id}/vote", { params, body });
  if (!data) throw error;
  return data;
}

export function counted(votes: Votes, value: Value): Votes {
  const { likes, dislikes, myVote } = votes;
  return {
    likes: likes - (myVote === "like" ? 1 : 0) + (value === "like" ? 1 : 0),
    dislikes: dislikes - (myVote === "dislike" ? 1 : 0) + (value === "dislike" ? 1 : 0),
    myVote: value === "none" ? undefined : value,
  };
}

/**
 * Helpful and Not helpful, one vote per reader that can change or be taken back. The counts change
 * at once and roll; the server's answer then settles them.
 */
export function VoteButtons({ kind, id, initial }: { kind: Kind; id: string; initial: Votes }) {
  const t = useTranslations("Engage");
  const signedIn = useSignInFirst();
  const [votes, setVotes] = useState(initial);

  async function vote(pressed: "like" | "dislike") {
    if (!signedIn()) return;
    const value = votes.myVote === pressed ? "none" : pressed;
    const before = votes;
    setVotes(counted(votes, value));
    try {
      setVotes(await send(kind, id, value));
    } catch {
      setVotes(before);
      notify.error(t("voteFailed"));
    }
  }

  return (
    <>
      <button
        type="button"
        aria-pressed={votes.myVote === "like"}
        aria-label={t("helpful", { count: votes.likes })}
        onClick={() => vote("like")}
        className={cn(
          voteClass,
          "group aria-pressed:bg-success-tint aria-pressed:font-semibold aria-pressed:text-success-text max-md:aria-pressed:bg-success-tint",
        )}
      >
        <ThumbsUp className={thumbClass} strokeWidth={2.4} aria-hidden />
        <Count value={votes.likes} />
      </button>
      <button
        type="button"
        aria-pressed={votes.myVote === "dislike"}
        aria-label={t("notHelpful", { count: votes.dislikes })}
        onClick={() => vote("dislike")}
        className={cn(
          voteClass,
          "group aria-pressed:bg-error-tint aria-pressed:font-semibold aria-pressed:text-error-text max-md:aria-pressed:bg-error-tint",
        )}
      >
        <ThumbsDown className={thumbClass} strokeWidth={2.4} aria-hidden />
        <Count value={votes.dislikes} />
      </button>
    </>
  );
}
