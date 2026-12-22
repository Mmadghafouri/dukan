/** A guest's cart line, kept in local storage until sign-in merges it into the account cart. */
export type GuestLine = {
  offerId: string;
  quantity: number;
  /** The price when added, so the cart can flag a change since. */
  seenPriceCents: number;
  savedForLater: boolean;
};

const KEY = "dukan-cart";
// The server's cap per cart (MAX_LINES)
const MAX_LINES = 50;

export function readGuestCart(): GuestLine[] {
  try {
    const lines: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(lines) ? lines.filter(isLine) : [];
  } catch {
    return [];
  }
}

export function writeGuestCart(lines: GuestLine[]) {
  if (lines.length) localStorage.setItem(KEY, JSON.stringify(lines));
  else localStorage.removeItem(KEY);
}

const isLine = (line: unknown): line is GuestLine => {
  const l = line as GuestLine;
  return (
    // The server refuses the whole cart over one bad id, so a bad line is dropped here
    /^[0-9a-f]{24}$/.test(String(l?.offerId)) &&
    Number.isInteger(l.quantity) &&
    l.quantity > 0 &&
    l.quantity <= 999 &&
    Number.isInteger(l.seenPriceCents) &&
    l.seenPriceCents >= 0 &&
    typeof l.savedForLater === "boolean"
  );
};

/** Same rules as the server's addItem: adds to the offer's line, capped by stock, back from Saved. */
export function addGuestLine(
  lines: GuestLine[],
  offer: { id: string; priceCents: number; stock: number },
  quantity: number,
): GuestLine[] {
  const line = lines.find((l) => l.offerId === offer.id);
  if (line) {
    return lines.map((l) =>
      l === line
        ? {
            ...l,
            quantity: Math.min(l.quantity + quantity, offer.stock),
            seenPriceCents: offer.priceCents,
            savedForLater: false,
          }
        : l,
    );
  }
  if (lines.length >= MAX_LINES) throw new Error("cart_full");
  return [
    ...lines,
    {
      offerId: offer.id,
      quantity: Math.min(quantity, offer.stock),
      seenPriceCents: offer.priceCents,
      savedForLater: false,
    },
  ];
}

/** A quantity change also takes the price now, like the server's setQuantity. */
export function patchGuestLine(
  lines: GuestLine[],
  offerId: string,
  patch: { quantity?: number; priceCents?: number; savedForLater?: boolean },
): GuestLine[] {
  return lines.map((l) =>
    l.offerId !== offerId
      ? l
      : {
          ...l,
          ...(patch.quantity !== undefined && { quantity: patch.quantity }),
          ...(patch.priceCents !== undefined && { seenPriceCents: patch.priceCents }),
          ...(patch.savedForLater !== undefined && { savedForLater: patch.savedForLater }),
        },
  );
}

export const removeGuestLine = (lines: GuestLine[], offerId: string) =>
  lines.filter((l) => l.offerId !== offerId);
