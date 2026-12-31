import type { components } from "@/lib/api-types";

type Product = components["schemas"]["Product"];
type Spec = Product["specs"][number];

export type Value =
  | { kind: "price"; cents: number }
  | { kind: "rating"; value: number; count: number }
  | { kind: "count"; value: number }
  | { kind: "spec"; spec: Spec };

/** One row of the comparison: a value per product (none when it isn't listed). */
export type Row = {
  key: string;
  label: string;
  values: (Value | undefined)[];
  // Every product shows the same, so "Only differences" hides it
  same: boolean;
  // The products with the best value; only for price and rating, where better is clear
  best: Set<number>;
};

const offersOf = (product: Product, condition: "new" | "used") =>
  product.variants.flatMap((v) => v[condition]).filter((o) => o.stock > 0);

const cheapest = (product: Product, condition: "new" | "used") => {
  const prices = offersOf(product, condition).map((o) => o.priceCents);
  return prices.length ? Math.min(...prices) : undefined;
};

/** The products holding the lowest (or highest) value, when at least two values differ. */
function bestOf(numbers: (number | undefined)[], better: "low" | "high") {
  const listed = numbers.filter((x): x is number => x !== undefined);
  if (listed.length < 2 || new Set(listed).size < 2) return new Set<number>();
  const top = better === "low" ? Math.min(...listed) : Math.max(...listed);
  return new Set(numbers.flatMap((x, i) => (x === top ? [i] : [])));
}

const sameValues = (values: unknown[]) => new Set(values.map((v) => JSON.stringify(v))).size < 2;

function row(
  key: string,
  label: string,
  values: (Value | undefined)[],
  best = new Set<number>(),
): Row {
  const comparable = values.map((v) =>
    v?.kind === "spec" ? [v.spec.value, v.spec.unit] : v && { ...v },
  );
  return { key, label, values, same: sameValues(comparable), best };
}

/**
 * The rows of the comparison: prices, sellers and rating, then every spec any of the products
 * lists, in the order they first appear. Labels for the price rows come from the caller.
 */
export function compareRows(
  products: Product[],
  labels = { newFrom: "New from", usedFrom: "Used from", sellers: "Sellers", rating: "Rating" },
) {
  const newFrom = products.map((p) => cheapest(p, "new"));
  const usedFrom = products.map((p) => cheapest(p, "used"));
  const ratings = products.map((p) => (p.ratingCount ? p.rating : undefined));
  const price = [
    row(
      "newFrom",
      labels.newFrom,
      newFrom.map((cents) => (cents === undefined ? undefined : { kind: "price", cents })),
      bestOf(newFrom, "low"),
    ),
    row(
      "usedFrom",
      labels.usedFrom,
      usedFrom.map((cents) => (cents === undefined ? undefined : { kind: "price", cents })),
      bestOf(usedFrom, "low"),
    ),
    row(
      "sellers",
      labels.sellers,
      products.map((p) => ({
        kind: "count",
        value: new Set([...offersOf(p, "new"), ...offersOf(p, "used")].map((o) => o.store.slug))
          .size,
      })),
    ),
    row(
      "rating",
      labels.rating,
      products.map((p) =>
        p.ratingCount ? { kind: "rating", value: p.rating, count: p.ratingCount } : undefined,
      ),
      bestOf(ratings, "high"),
    ),
  ];

  const keys: { key: string; label: string }[] = [];
  for (const spec of products.flatMap((p) => p.specs)) {
    if (!keys.some((k) => k.key === spec.key)) keys.push({ key: spec.key, label: spec.label });
  }
  const specs = keys.map(({ key, label }) =>
    row(
      `spec-${key}`,
      label,
      products.map((p) => {
        const spec = p.specs.find((s) => s.key === key);
        return spec && { kind: "spec", spec };
      }),
    ),
  );
  return { price, specs };
}
