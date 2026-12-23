import { expect, test, vi } from "vitest";
import { counted } from "./vote-buttons";

vi.mock("@/i18n/navigation", () => ({}));

test("a vote adds one, a change moves it, a second press takes it back", () => {
  const none = { likes: 3, dislikes: 1 };
  const liked = counted(none, "like");
  expect(liked).toEqual({ likes: 4, dislikes: 1, myVote: "like" });
  expect(counted(liked, "dislike")).toEqual({ likes: 3, dislikes: 2, myVote: "dislike" });
  expect(counted(liked, "none")).toEqual({ likes: 3, dislikes: 1, myVote: undefined });
});
