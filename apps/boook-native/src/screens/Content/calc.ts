// The owner earnings calculator of the home page, same maths as the site (src/features/site/Calculator.tsx). Pure code.
export interface Tier { label: string; pct: number }
export const DEFAULT_TIERS: Tier[] = [{ label: '1', pct: 0.35 }, { label: '2 to 3', pct: 0.28 }, { label: '4 to 6', pct: 0.22 }, { label: '7 to 10', pct: 0.18 }, { label: '11+', pct: 0.15 }];
export const feePct = (label: string, tiers: Tier[]): number => tiers.find((t) => t.label === label)?.pct ?? tiers[0]?.pct ?? 0.35;

export interface PropertyIn { rate: number; occupancy: number; cleaning: number; pct: number; /** nights in an average stay */ stay?: number; /** the site's setting: who keeps the cleaning fee */ cleaningTo?: string }
export function property({ rate, occupancy, cleaning, pct, stay, cleaningTo }: PropertyIn) {
  const gross = rate * (30 * occupancy / 100);
  const bookings = (30 * occupancy / 100) / (stay || 3.5);
  const cleaningRev = cleaning * bookings;
  const fee = gross * pct;
  const net = gross + (cleaningTo === 'owner' ? cleaningRev : 0) - fee;
  return { gross, bookings, cleaningRev, fee, net, annual: net * 12 };
}
export interface VehicleIn { rate: number; days: number; insurance: number; pct: number }
export function vehicle({ rate, days, insurance, pct }: VehicleIn) {
  const gross = rate * days;
  const fee = gross * pct;
  const net = gross - fee - insurance;
  return { gross, fee, net, annual: net * 12 };
}
export const money = (n: number): string => `${n < 0 ? '-' : ''}$${Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
/** A typed or dragged number kept inside the slider's range; empty or bad text gives the minimum. */
export const clampNum = (v: unknown, lo: number, hi: number): number => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
