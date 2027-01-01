// Book by kind (platform REQ-148): what the address of a pick may ask, for the page, the app and the tests. Pure. The kinds and the
// pick itself are in the database (app.kinds, app.kind_pick, 0257).
import { REGIONS } from '../features/supply/words.ts';
import { isDay } from './cards.ts';

export interface PickAsk { kind: string; where: string; from: string; to: string; guests: string }
export const NEAR_TORONTO = 'near';
/** The kinds that are nights, so a day to leave is needed. */
export const PICK_STAYS: ReadonlySet<string> = new Set(['hotel', 'cottage', 'condo', 'bnb']);
export const PLACES: Array<[string, string]> = [[NEAR_TORONTO, 'Within 2 hours of Toronto'], ...Object.entries(REGIONS)];
const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] : v) ?? '';
/** The address, cleaned: what nobody could pick is dropped. */
export function readPick(q: Record<string, string | string[] | undefined>, today: string): PickAsk {
  const from = one(q.from), to = one(q.to), where = one(q.where), guests = one(q.guests), good = isDay(from) && from >= today;
  return { kind: /^[a-z_]{2,20}$/.test(one(q.kind)) ? one(q.kind) : '', where: PLACES.some(([k]) => k === where) ? where : NEAR_TORONTO, from: good ? from : '', to: good && isDay(to) && to >= from ? to : '', guests: /^[1-9]\d?$/.test(guests) ? guests : '2' };
}
/** The page of the picked listing, with the days and people already in its form. */
export const pickedHref = (slug: string, item: string, a: PickAsk): string => `/find/b/${slug}?${new URLSearchParams({ pick: a.kind, item, from: a.from, ...(a.to ? { to: a.to } : {}), guests: a.guests })}`;
/** Over the page of a pick. */
export const pickedWords = (label: string): string => `Our pick for "${label}": the lowest price for your days. If it has to change, we look for one like it, at a similar price.`;
