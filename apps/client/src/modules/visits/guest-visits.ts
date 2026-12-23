/** A guest's product views, newest first, kept in local storage until sign-in sends them over. */
export type GuestVisit = { product: string; viewedAt: string };

const KEY = "dukan-visits";
// The server's caps (MAX_VISITS, VISIT_DAYS)
const MAX_VISITS = 50;
const DAY = 24 * 60 * 60 * 1000;
const VISIT_DAYS = 30;

const isVisit = (v: unknown): v is GuestVisit => {
  const visit = v as GuestVisit;
  return typeof visit?.product === "string" && !Number.isNaN(Date.parse(visit.viewedAt));
};

/** The visits of the last 30 days, newest first; anything unreadable is dropped. */
export function readGuestVisits(now = Date.now()): GuestVisit[] {
  try {
    const visits: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(visits)) return [];
    return visits
      .filter(isVisit)
      .filter((v) => now - Date.parse(v.viewedAt) < VISIT_DAYS * DAY)
      .slice(0, MAX_VISITS);
  } catch {
    return [];
  }
}

export function writeGuestVisits(visits: GuestVisit[]) {
  if (visits.length) localStorage.setItem(KEY, JSON.stringify(visits));
  else localStorage.removeItem(KEY);
}

/** The product moves to the top; the 50 newest are kept. */
export function withVisit(visits: GuestVisit[], product: string, at = new Date()): GuestVisit[] {
  return [
    { product, viewedAt: at.toISOString() },
    ...visits.filter((v) => v.product !== product),
  ].slice(0, MAX_VISITS);
}
