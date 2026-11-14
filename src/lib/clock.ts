import { dayClockTo, torontoAt } from '../../packages/kit/src/time/clock.ts';

// Dates and times written the same way by the server and by every browser (Toronto time, Intl's numbers, our words),
// so a page never fails to hydrate on a date (ported from the reference platform's Release 46). No Intl words: their
// spacing and abbreviations change with the ICU version.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "Nov 8, 2026, 3:05 p.m." in Toronto time. */
export function dayClock(iso: string): string { const p = torontoAt(iso); return p ? `${dayClockTo(iso).replace(/^(\w+ \d+),/, `$1, ${p.year},`)}` : ''; }
/** A calendar date ("2026-11-08") as "Sun, Nov 8, 2026". */
export function calendarDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return '';
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  return `${DAY[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]}, ${MON[mo - 1]} ${d}, ${y}`;
}
