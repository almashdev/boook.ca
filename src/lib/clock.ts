import { dayClockTo, torontoAt } from '@almash/kit/src/time/clock.ts';
import { day, dayRange } from './dates.ts';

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
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2027-03-01" or "2027-03" as "March 2027". */
export const monthName = (iso: string): string => { const m = MONTHS[Number(iso.slice(5, 7)) - 1]; return m ? `${m} ${iso.slice(0, 4)}` : iso; };
/** A sentence stored by the database with ISO dates in it (a to-do, an alert, an activity line), its dates in words and a minus amount as -$5. */
export const datesInWords = (text: string | null | undefined): string => (text ?? '')
  .replace(/\b(\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})\b/g, (_m, a: string, b: string) => dayRange(a, b))
  .replace(/(?<![\w-])\d{4}-\d{2}-\d{2}(?![\w-])/g, (d) => day(d) || d)
  .replace(/(?<!\d)1 guests\b/g, '1 guest')
  .replace(/\$-(?=\d)/g, '-$');
/** How far off check-in is, as a sentence start: "Check-in is 3 days away". */
export const untilCheckIn = (days: number): string => (days > 1 ? `Check-in is ${days} days away` : days === 1 ? 'Check-in is tomorrow' : 'Check-in day is here');
