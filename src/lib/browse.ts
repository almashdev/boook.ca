// The one list of everything to book (REQ-125): what its address may ask, the words of each filter, and the order. Pure, read by
// the page, the app's API and the tests. The database counts and pages (app.browse, 0158); the kit draws the filters.
import { change, chosen, OPEN, readState, SORT_WORDS, type BrowseState, type Choice, type Filter } from '@almash/kit/browse';
import { HOME_WORDS } from '@almash/kit/supply';
import { isDay } from './cards.ts';
import { FIVE } from './offer.ts';
import { offerWord, REGIONS, styleWord } from '../features/supply/words.ts';

export type Type = (typeof FIVE)[number]['type'];
export const KEYS = ['type', 'where', 'town', 'from', 'to', 'guests', 'home', 'beds', 'has', 'min', 'max', 'photo', 'q'] as const;
export const NOUN: [string, string] = ['place or ride', 'places and rides'];
export const SORTS: Choice[] = [{ value: '', label: SORT_WORDS.near }, { value: 'low', label: SORT_WORDS.low }, { value: 'high', label: SORT_WORDS.high }, { value: 'new', label: SORT_WORDS.new }];
const NOUNS: Record<Type, [string, string]> = { car: ['car', 'cars'], boat: ['boat listing', 'boat listings'], jet_ski: ['jet ski listing', 'jet ski listings'], stay: ['stay', 'stays'], chauffeur: ['chauffeur', 'chauffeurs'] };
export const nounOf = (s: BrowseState): [string, string] => NOUNS[s.type as Type] ?? NOUN;
/** What one listing is, on its photo. */
export const KIND_WORD: Record<Type, string> = { car: 'Car', boat: 'Boat', jet_ski: 'Jet ski', stay: 'Stay', chauffeur: 'Chauffeur' };
/** The category words of our own listings (app.listing) as one of the five; a club or an event is none of them. */
export const typeOfOwn = (category: string): Type | null => (({ property: 'stay', vehicle: 'car', boat: 'boat' }) as Record<string, Type>)[category] ?? null;

const whole = (v: string | undefined, lo: number, hi: number): string => (v && /^\d{1,6}$/.test(v) && Number(v) >= lo && Number(v) <= hi ? String(Number(v)) : '');
const keysIn = (v: string | undefined, max = 12): string => (v ?? '').split(',').filter((x) => /^[a-z0-9_]{2,40}$/.test(x)).slice(0, max).join(',');
/** The address, cleaned: a value nobody could pick is dropped, and so is a filter that has no sense in the chosen category. */
export function readBrowse(params: Record<string, string | string[] | undefined> | URLSearchParams): BrowseState {
  const s = readState(KEYS, params), type = FIVE.some((k) => k.type === s.type) ? s.type! : '', stays = !type || type === 'stay';
  const from = isDay(s.from), to = isDay(s.to), min = whole(s.min, 1, 100000), max = whole(s.max, 1, 100000), where = s.where === 'near' || Object.hasOwn(REGIONS, s.where ?? '') ? s.where! : '';
  return change({}, { type, where, town: where && /^[a-z0-9-]{1,80}$/.test(s.town ?? '') ? s.town : '', from, to: from && to > from ? to : '', guests: whole(s.guests, 2, 50),
    home: stays || type === 'car' ? keysIn(s.home) : '', beds: stays ? whole(s.beds, 1, 9) : '', has: type ? keysIn(s.has) : '', min, max: max && (!min || Number(max) >= Number(min)) ? max : '', photo: s.photo === '1' ? '1' : '',
    q: (s.q ?? '').replace(/[^\p{L}\p{N}' .&-]/gu, '').trim().slice(0, 60), [OPEN]: keysIn(s[OPEN]).split(',').filter((k) => ['home', 'beds', 'guests', 'price'].includes(k)).join(','), sort: SORTS.some((o) => o.value === s.sort) ? s.sort : '', page: s.page });
}
/** What the database is asked (app.browse). */
export const ask = (s: BrowseState, size: number): Record<string, unknown> => ({ type: s.type, near: s.where === 'near', region: s.where && s.where !== 'near' ? s.where : '', town: s.town, home: chosen(s, 'home'), beds: s.beds, guests: s.guests, has: chosen(s, 'has'),
  min: s.min, max: s.max, photo: s.photo === '1', q: s.q, from: s.from, to: s.to, open: chosen(s, OPEN), sort: s.sort ?? 'best', page: Number(s.page ?? 1), size });

type Counts = Record<string, number>;
export interface Found<Card> { total: number; all: number; taken: number; items: Array<{ x: string } | { c: Card }>; type: Counts; region: Counts; near: number; towns: Array<{ slug: string; town: string; n: number }>;
  home: Counts; beds: Counts; guests: Counts; has: Counts; photo: number; untold: { home: number; beds: number; guests: number; price: number } }
const STAY_KINDS = new Set([...Object.keys(HOME_WORDS), 'hotel', 'motel', 'inn', 'bed_and_breakfast', 'lodge', 'resort', 'hostel', 'loft', 'townhouse', 'studio', 'basement_suite', 'bungalow', 'duplex']);
/** A word of a list, and never what every object has ("constructor"). */
const own = (list: object, k: string): string | undefined => (Object.hasOwn(list, k) ? (list as Record<string, string>)[k] : undefined);
/** A kind of place or car in words. */
export const homeWord = (k: string): string => own(HOME_WORDS, k) ?? (k === 'suv' ? 'SUV' : styleWord(k));
const listed = (c: Counts, word: (k: string) => string, keep: (k: string) => boolean = () => true): Choice[] => Object.entries(c).filter(([k]) => keep(k)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([value, n]) => ({ value, label: word(value), n }));
const least = (c: Counts, word: string): Choice[] => Object.entries(c).sort((a, b) => Number(a[0]) - Number(b[0])).map(([value, n]) => ({ value, label: `${value} ${word}`, n }));
/** A chosen value with nothing left behind it still has its word in the list, so it can be seen and taken off. */
const keep = (options: Choice[], on: string[], word: (k: string) => string): Choice[] => [...options, ...on.filter((v) => !options.some((o) => o.value === v)).map((value) => ({ value, label: word(value), n: 0 }))];
const HAS_WORDS: Record<Type, string> = { car: 'The car', boat: 'Boats and extras', jet_ski: 'What they rent', stay: 'What it has', chauffeur: 'Vehicles and trips' };
/** What a car of the feed is for the filters: its body and its class, and one word for each gearbox and fuel. */
export function carFacts(c: { class?: string | null; body_style?: string | null; transmission?: string | null; fuel?: string | null }): { homes: string[]; has: string[] } {
  const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''), body = c.body_style ? (/\bsuv\b|sport utility/i.test(c.body_style) ? 'suv' : key(c.body_style)) : '';
  const gears = /^automatic/i.test(c.transmission ?? '') ? 'automatic' : key(c.transmission ?? ''), fuel = /^gas/i.test(c.fuel ?? '') ? 'gas' : key(c.fuel ?? '');
  return { homes: [...new Set([body, key(c.class ?? '')])].filter(Boolean), has: [gears, fuel].filter(Boolean) };
}
const HAS_CAR: Record<string, string> = { automatic: 'Automatic', manual: 'Manual', gas: 'Gas', electric: 'Electric', hybrid: 'Hybrid', plug_in_hybrid: 'Plug-in hybrid', diesel: 'Diesel' };

export function filtersOf(s: BrowseState, f: Pick<Found<unknown>, 'type' | 'region' | 'near' | 'towns' | 'home' | 'beds' | 'guests' | 'has' | 'photo' | 'untold'>, today: string): Filter[] {
  const type = s.type as Type | undefined, stays = !type || type === 'stay', hasWord = (k: string) => own(HAS_CAR, k) ?? offerWord(k), out: Filter[] = [];
  out.push({ kind: 'one', key: 'type', label: 'What to book', any: 'Everything', lead: true, resets: ['home', 'beds', 'has', 'min', 'max', OPEN], options: FIVE.map((k) => ({ value: k.type, label: k.label, n: f.type[k.type] ?? 0 })) });
  out.push({ kind: 'one', key: 'where', label: 'Where', any: 'Anywhere in Canada', resets: ['town'], options: [{ value: 'near', label: 'Toronto and the GTA', n: f.near }, ...listed(f.region, (k) => REGIONS[k] ?? k)] });
  if (s.where) out.push({ kind: 'one', key: 'town', label: 'Town', any: 'Every town', options: keep(f.towns.map((t) => ({ value: t.slug, label: t.town, n: t.n })), chosen(s, 'town'), (k) => k.replace(/-/g, ' ')) });
  out.push({ kind: 'dates', key: 'dates', keys: ['from', 'to'], label: 'Dates', labels: ['First day', 'Last day'], min: today, hint: type === 'car' ? 'The available days of a car are on its CarmaCars.ca page.' : 'Leaves out what we know is taken or closed. Cars show their available days on CarmaCars.ca.' });
  if (stays || type === 'car') out.push({ kind: 'many', key: 'home', label: type === 'car' ? 'Kind of car' : type ? 'Type of place' : 'Type of stay', options: keep(listed(f.home, homeWord, (k) => type === 'car' || STAY_KINDS.has(k)), chosen(s, 'home'), homeWord), ...(type === 'car' ? {} : { untold: f.untold.home }) });
  if (stays) out.push({ kind: 'one', key: 'beds', label: 'Bedrooms', any: 'Any', options: least(f.beds, 'or more'), untold: f.untold.beds });
  out.push({ kind: 'one', key: 'guests', label: type === 'car' ? 'Seats' : 'People', any: 'Any', options: keep(least(f.guests, 'or more'), chosen(s, 'guests'), (k) => `${k} or more`), untold: f.untold.guests });
  out.push({ kind: 'range', key: 'price', keys: ['min', 'max'], label: 'Price ($)', labels: ['Lowest', 'Highest'], hint: 'By the night, day, hour or trip, as each one states it.', untold: f.untold.price });
  if (type) out.push({ kind: 'many', key: 'has', label: HAS_WORDS[type], options: keep(listed(f.has, hasWord), chosen(s, 'has'), hasWord) });
  out.push({ kind: 'flag', key: 'photo', label: 'Has a photo', n: f.photo }, { kind: 'text', key: 'q', label: type === 'car' ? 'Make, model or town' : 'Name or town' });
  return out;
}
