// REQ-103 (kit upsell): "Add 2 more nights and the weekly stay price applies". Built from two real quotes
// of the same function (the dates asked for and the dates that reach 7 nights), so the length-of-stay discount, the weekend
// price and the lead-time rule are the database's, never worked out here. Pure: the second quote is passed in.
import { upsell, upsellText } from '@almash/kit/upsell';

export interface QuoteLines { lines: Array<{ code: string; label: string; amount_cents: number }>; free?: boolean }
export interface Nudge { text: string; button: string; addNights: number }
const NIGHTS = { one: 'night', many: 'nights' };
const STAY = new Set(['nights', 'weekend_nights', 'rule_nights', 'length_discount', 'lead_time', 'price_limit', 'price']);
/** What the stay itself costs: the night lines and their discounts, before fees and tax. */
export const stayCents = (q: QuoteLines): number => q.lines.filter((l) => STAY.has(l.code)).reduce((n, l) => n + l.amount_cents, 0);
const day = (d: string) => Date.parse(`${d}T12:00:00Z`);
export const nightsOf = (a: string, b: string): number => Math.round((day(b) - day(a)) / 86_400_000);
export const addNights = (d: string, n: number): string => new Date(day(d) + n * 86_400_000).toISOString().slice(0, 10);
/** The date a stay of 7 nights from `a` ends, when 1 to 3 more nights would reach it; otherwise null (no second quote needed). */
export const weekEnd = (a: string, b: string): string | null => { const n = nightsOf(a, b); return n >= 4 && n < 7 ? addNights(a, 7) : null; };

export function nudgeFor(a: string, b: string, first: QuoteLines, week: QuoteLines | null): Nudge | null {
  const n = nightsOf(a, b);
  if (!week || week.free === false || !week.lines.some((l) => l.code === 'length_discount')) return null;
  const u = upsell({ units: n, totalCents: stayCents(first), steps: [{ at: 7, priceCents: stayCents(week), name: 'weekly stay price', maxAdd: 3 }] });
  return u ? { ...upsellText(u, NIGHTS), addNights: u.addUnits } : null;
}
