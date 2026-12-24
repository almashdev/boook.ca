import { dayClock } from './clock.ts';
/** A moment as its Toronto day: "Nov 8, 2026". */
export const torontoDay = (iso: string | null | undefined): string => (iso ? dayClock(iso).split(', ').slice(0, 2).join(', ') : '');
