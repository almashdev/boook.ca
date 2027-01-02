import { LOST as KIT, lostWord as kitWord } from '@almash/kit/leads';

// Why a lead was lost, in our words: "available", never "free" (db/migrations/0292). Goes when the kit says it itself.
const DATES = 'Not available on their dates';
export const LOST: [string, string][] = KIT.map(([v, t]) => [v, v === 'dates' ? DATES : t]);
export const lostWord = (v: string): string => v === 'dates' ? DATES : kitWord(v);
