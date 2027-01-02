// Calendar dates and clock times as people read them, the same on the server and in every browser (no Intl words, as in clock.ts).
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function parts(iso: string | null | undefined): { y: number; m: string; d: number } | null {
  const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  const m = x ? MON[Number(x[2]) - 1] : undefined;
  return x && m ? { y: Number(x[1]), m, d: Number(x[3]) } : null;
}
/** "2027-01-03" as "Jan 3, 2027". Empty for a missing date. */
export function day(iso: string | null | undefined): string { const p = parts(iso); return p ? `${p.m} ${p.d}, ${p.y}` : ''; }
/** "Jan 3 to 6, 2027", "Jan 30 to Feb 2, 2027", "Dec 30, 2026 to Jan 2, 2027". One date when the other is missing or the same. */
export function dayRange(from: string | null | undefined, to: string | null | undefined): string {
  const a = parts(from), b = parts(to);
  if (!a || !b) return day(from) || day(to);
  if (a.y !== b.y) return `${day(from)} to ${day(to)}`;
  if (a.m !== b.m) return `${a.m} ${a.d} to ${b.m} ${b.d}, ${b.y}`;
  return a.d === b.d ? day(from) : `${a.m} ${a.d} to ${b.d}, ${b.y}`;
}
/** When a stay starts and ends, beside its dates: "Check-in from 4:00 p.m., check-out by 11:00 a.m." Empty when a time is missing. */
export const stayTimes = (from: string | null | undefined, until: string | null | undefined): string => (from && until ? `Check-in from ${clock12(from)}, check-out by ${clock12(until)}` : '');
/** "16:00" as "4:00 p.m.". Words that are not a time come back as they are. */
export function clock12(time: string | null | undefined): string {
  const x = /^(\d{1,2}):(\d{2})/.exec(time ?? ''), h = Number(x?.[1]);
  return x && h < 24 ? `${h % 12 || 12}:${x[2]} ${h < 12 ? 'a.m.' : 'p.m.'}` : (time ?? '');
}
