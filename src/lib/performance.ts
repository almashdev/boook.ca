// The owner's numbers from the months the database counted (app.owner_performance): occupancy, average nightly rate and
// revenue per available night. A rate with nothing to divide by is null, never zero.
export interface PerfMonth { month: string; nights: number; available: number; booked: number; revenue_cents: number }
export interface Rates { available: number; booked: number; revenue_cents: number; occupancy: number | null; nightly_cents: number | null; per_available_cents: number | null }
export function rates(rows: Array<Pick<PerfMonth, 'available' | 'booked' | 'revenue_cents'>>): Rates {
  const sum = (k: 'available' | 'booked' | 'revenue_cents') => rows.reduce((a, r) => a + r[k], 0);
  const available = sum('available'), booked = sum('booked'), revenue_cents = sum('revenue_cents');
  return { available, booked, revenue_cents, occupancy: available ? booked / available : null, nightly_cents: booked ? Math.round(revenue_cents / booked) : null, per_available_cents: available ? Math.round(revenue_cents / available) : null };
}
/** "2027-01" and -1 is "2026-12". */
export function monthAdd(month: string, n: number): string {
  const i = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}
export interface MonthRow { month: string; now: PerfMonth | null; before: PerfMonth | null }
/** The last twelve months up to `today`, each beside the same month a year before. */
export function lastTwelve(rows: PerfMonth[], today: string): MonthRow[] {
  const by = new Map(rows.map((r) => [r.month, r])), end = today.slice(0, 7);
  return Array.from({ length: 12 }, (_, i) => { const m = monthAdd(end, i - 11); return { month: m, now: by.get(m) ?? null, before: by.get(monthAdd(m, -12)) ?? null }; });
}
/** A change in percent, in words; null when there is nothing to compare with. */
export function change(now: number, before: number | null | undefined): string | null {
  if (!before) return null;
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? 'the same' : `${Math.abs(p)}% ${p > 0 ? 'more' : 'less'}`;
}
/** A round top for an axis: its half is round too. */
export function niceTop(v: number): number { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((x) => x * p).find((x) => x >= v)!; }
