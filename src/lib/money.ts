// Money and stay maths shared by the pages and the request form. The database has the same rule (app.estimate_cents);
// the database's figure is the one stored.
export type PriceUnit = 'night' | 'day' | 'evening' | 'person' | 'half-day' | 'hour';

/** `exact`: always two decimals (offers, receipts). Otherwise whole dollars show without cents. */
export const dollars = (cents: number, exact = false): string => { const d = exact || cents % 100 !== 0 ? 2 : 0; return `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-CA', { maximumFractionDigits: d, minimumFractionDigits: d })}`; };

/** Nights between two ISO dates (check-out day is available). 0 when either is missing or out is not after in. */
export function nightsBetween(checkIn: string | null | undefined, checkOut: string | null | undefined): number {
  if (!checkIn || !checkOut) return 0;
  const a = Date.parse(`${checkIn}T00:00:00Z`), b = Date.parse(`${checkOut}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.round((b - a) / 86_400_000);
}

/** Per night and per day: price x nights. Per person: price x guests. Any other unit: one unit. */
export function estimateCents(priceCents: number, unit: PriceUnit, nights: number, guests: number): number {
  if (unit === 'night' || unit === 'day') return priceCents * Math.max(nights, 1);
  if (unit === 'person') return priceCents * Math.max(guests, 1);
  return priceCents;
}

/** True when [aIn, aOut) and [bIn, bOut) share a night. */
export const nightsOverlap = (aIn: string, aOut: string, bIn: string, bOut: string): boolean => aIn < bOut && bIn < aOut;

export const unitLabel = (unit: string): string => ({ night: 'night', day: 'day', evening: 'evening', person: 'person', 'half-day': 'half day', hour: 'hour' }[unit] ?? unit);
