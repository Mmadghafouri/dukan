/** "Karimi Tech" → "karimi-tech". Letters of every language are kept. */
export function slugify(name: string) {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}
