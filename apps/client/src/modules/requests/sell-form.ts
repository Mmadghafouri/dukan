import type { COUNTRIES, ID_TYPES, SELL_CONDITIONS, STARTING_SIZES } from "./use-requests";

export const PARTS = ["store", "sell", "contact", "identity", "payouts"] as const;
export type Part = (typeof PARTS)[number];
export type Files = { logo?: File; idFront?: File; idBack?: File };
export type SellForm = {
  name: string;
  description: string;
  categories: string[];
  condition: (typeof SELL_CONDITIONS)[number];
  startingSize: (typeof STARTING_SIZES)[number];
  email: string;
  phone: string;
  country: (typeof COUNTRIES)[number];
  city: string;
  idType: (typeof ID_TYPES)[number];
  idNumber: string;
  holder: string;
  bank: string;
  iban: string;
  agree: boolean;
};

const IBAN = /^IQ\d{2}[A-Z0-9]{19}$/;

/** Each missing item, in form order, with the part it belongs to (the server's rules). */
export function problems(f: SellForm, files: Files) {
  const len = (s: string) => s.trim().length;
  const list: [Part, string, boolean][] = [
    ["store", "name", len(f.name) < 3 || len(f.name) > 40],
    ["store", "description", len(f.description) < 20 || len(f.description) > 160],
    ["store", "logo", !files.logo],
    ["sell", "categories", f.categories.length === 0],
    ["contact", "email", !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())],
    ["contact", "phone", f.phone.replace(/\D/g, "").length < 10],
    ["contact", "city", len(f.city) < 2],
    ["identity", "idNumber", len(f.idNumber) < 6],
    ["identity", "idFiles", !files.idFront || !files.idBack],
    ["payouts", "holder", len(f.holder) < 3],
    ["payouts", "bank", !f.bank],
    ["payouts", "iban", !IBAN.test(f.iban.replace(/\s/g, "").toUpperCase())],
    ["payouts", "agree", !f.agree],
  ];
  return list.filter(([, , bad]) => bad).map(([part, key]) => ({ part, key }));
}
