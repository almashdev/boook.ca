// Dates and times as people read them, the same on the server and in every browser (no Intl words: their spacing changes
// with the browser's version). Input is a calendar date ("2027-01-03") or a 24-hour time ("16:00"); anything else gives ''.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parts = (iso: string | null | undefined): [number, string, number] | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m && MON[Number(m[2]) - 1] ? [Number(m[1]), MON[Number(m[2]) - 1]!, Number(m[3])] : null;
};
/** "2027-01-03" as "Jan 3, 2027". */
export function day(iso: string | null | undefined): string { const p = parts(iso); return p ? `${p[1]} ${p[2]}, ${p[0]}` : ''; }
/** Two dates as "Jan 3 to 6, 2027", "Jan 30 to Feb 2, 2027" or "Dec 30, 2026 to Jan 2, 2027". */
export function dayRange(from: string | null | undefined, to: string | null | undefined): string {
  const a = parts(from), b = parts(to);
  if (!a || !b) return day(from) || day(to);
  if (a[0] !== b[0]) return `${day(from)} to ${day(to)}`;
  return a[1] === b[1] ? `${a[1]} ${a[2]} to ${b[2]}, ${a[0]}` : `${a[1]} ${a[2]} to ${b[1]} ${b[2]}, ${a[0]}`;
}
/** "16:00" as "4:00 p.m.". */
export function clock12(time: string | null | undefined): string {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)/.exec(time ?? '');
  if (!m) return '';
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}
