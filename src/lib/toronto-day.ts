import { isoDay } from '@almash/kit/time';
import { dayClock } from './clock.ts';
/** A moment as its Toronto day: "Nov 8, 2026". */
export const torontoDay = (iso: string | null | undefined): string => (iso ? dayClock(iso).split(', ').slice(0, 2).join(', ') : '');
/** Today in Toronto, as a calendar date ("2026-11-08"). */
export const torontoToday = (now = new Date()): string => isoDay(now);
/** Tomorrow in Toronto. */
export const torontoTomorrow = (): string => torontoToday(new Date(Date.now() + 864e5));
