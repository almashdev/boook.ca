import { isoDay } from '@almash/kit/time';
import { dayClock } from './clock.ts';
/** A moment as its Toronto day: "Nov 8, 2026". */
export const torontoDay = (iso: string | null | undefined): string => (iso ? dayClock(iso).split(', ').slice(0, 2).join(', ') : '');
/** Today in Toronto, as a calendar date ("2026-11-08"). */
export const torontoToday = (now = new Date()): string => isoDay(now);
/** Tomorrow in Toronto. */
export const torontoTomorrow = (): string => torontoToday(new Date(Date.now() + 864e5));
/** The day in Toronto so many days from now. */
export const torontoIn = (days: number): string => torontoToday(new Date(Date.now() + days * 864e5));
/** Minutes from UTC in Toronto at that moment: -300 in winter, -240 in summer. */
export const torontoOffset = (at = new Date()): number => {
  const [y, m, d, h, min] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(at).filter((p) => p.type !== 'literal').map((p) => Number(p.value)) as [number, number, number, number, number];
  return Math.round((Date.UTC(y, m - 1, d, h, min) - at.getTime()) / 60_000);
};
