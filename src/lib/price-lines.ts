import { dollars } from './money.ts';

/** The lines of a price staff may change, for the site and the app: its place and its amount now ("0:30000"), then its words.
 *  Taxes follow by themselves, and nights taken off or put back are changed with the check-out day. */
export interface PriceLine { code: string; label: string; amount_cents: number; tax?: boolean }
export const changeable = (lines: PriceLine[]): Array<[string, string]> => lines.flatMap((l, i) => (l.tax || l.code === 'nights_back' || l.code === 'nights_again' ? [] : [[`${i}:${l.amount_cents}`, `${l.label}, ${dollars(l.amount_cents, true)}`] as [string, string]]));
