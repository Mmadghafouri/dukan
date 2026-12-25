// No "use client": the header and footer read the paths on the server

export const SORTS = [
  "relevance",
  "best_selling",
  "most_viewed",
  "newest",
  "price_asc",
  "price_desc",
  "top_rated",
] as const;
export const GRADES = ["like_new", "good", "fair"] as const;
export const DISCOUNT_STEPS = [10, 20, 25] as const;
export const SOLD_WINDOWS = [7, 30] as const;
export const ADDED_WINDOWS = [1, 7, 30] as const;

export type PresetPage = {
  path: string;
  sort?: (typeof SORTS)[number];
  soldWithin?: (typeof SOLD_WINDOWS)[number];
  addedWithin?: (typeof ADDED_WINDOWS)[number];
};
/** The header's four lists: each is the whole store with one filter always on. */
export const PRESETS = {
  deals: { path: "/deals" },
  best: { path: "/best-sellers", sort: "best_selling", soldWithin: 7 },
  used: { path: "/used" },
  new: { path: "/new", sort: "newest", addedWithin: 30 },
} satisfies Record<string, PresetPage>;
export type Preset = keyof typeof PRESETS;
