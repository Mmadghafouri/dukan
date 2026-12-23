import { latinDigits } from "@/i18n/format";

/** "250", "250.5", "۲۵۰" or "1,000" typed into an amount field, in cents; null if not a number. */
export function dollarsToCents(text: string): number | null {
  const clean = latinDigits(text)
    .replace(/[,\s$]/g, "")
    .replace("٫", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** Cents as a plain amount for an input: 25000 → "250", 24850 → "248.50". */
export const centsToDollars = (cents: number) =>
  cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100);
