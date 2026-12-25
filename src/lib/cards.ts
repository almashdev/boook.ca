// The marketplace: what a card carries, the filters and their web address, the order, and the closest matches when
// nothing fits. Pure, shared by the home search, /book, /saved and the server; the database's own dates rule
// (app.taken_slugs) says which places are taken.
import type { PriceUnit } from './money.ts';
import { amenity } from './amenities.ts';

export interface Card { slug: string; category: string; title: string; location: string; market: string; description: string; price_cents: number; price_unit: PriceUnit; max_guests: number;
  images: string[]; available: boolean; is_sample: boolean; bedrooms: number | null; beds: number | null; baths: number | null; amenities: string[]; min_nights?: number }
/** A card of the list on /book. With `url` it opens there: a car on CarmaCars.ca, or a local business's own page. */
export interface ListCard extends Omit<Card, 'price_cents'> { price_cents: number | null; url?: string; cta?: string; /** whose photo it is, when it loads from a business's own website */ credit?: string }
export const toCard = (l: Card): Card => ({ slug: l.slug, category: l.category, title: l.title, location: l.location, market: l.market, description: l.description, price_cents: l.price_cents, price_unit: l.price_unit,
  max_guests: l.max_guests, images: l.images.slice(0, 1), available: l.available, is_sample: l.is_sample, bedrooms: l.bedrooms, beds: l.beds, baths: l.baths, amenities: l.amenities, min_nights: l.min_nights });

export const CATEGORY_LABELS: Record<string, string> = { property: 'Property', vehicle: 'Vehicle', boat: 'Boat', club: 'Club & Lounge', event: 'Event', chauffeur: 'Chauffeur' };
export const MARKETS = [{ value: 'all', label: 'Anywhere' }, { value: 'Toronto', label: 'Toronto' }, { value: 'GTA', label: 'GTA' }, { value: 'USA', label: 'USA' }];
export const SORTS = [{ value: 'best', label: 'Our order' }, { value: 'low', label: 'Price, low to high' }, { value: 'high', label: 'Price, high to low' }, { value: 'guests', label: 'Most guests' }];

export interface Filters { type: string; city: string; from: string; to: string; guests: number; min: number | null; max: number | null; beds: number; am: string[]; sort: string }
export const NO_FILTERS: Filters = { type: 'all', city: 'all', from: '', to: '', guests: 1, min: null, max: null, beds: 0, am: [], sort: 'best' };
const isDay = (s: string | null) => (s && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) ? s : '');
const int = (s: string | null, lo: number, hi: number): number | null => (s && /^\d{1,6}$/.test(s) && Number(s) >= lo && Number(s) <= hi ? Number(s) : null);
const pick = (s: string | null, all: string[], dflt: string) => (s && all.includes(s) ? s : dflt);

/** The filters in a web address; anything unknown or out of range is left at its default. */
export function readFilters(q: { get(k: string): string | null }): Filters {
  const from = isDay(q.get('from')), to = isDay(q.get('to'));
  return { type: pick(q.get('type'), Object.keys(CATEGORY_LABELS), 'all'), city: pick(q.get('city'), MARKETS.map((m) => m.value), 'all'), from, to: to > from ? to : '', guests: int(q.get('guests'), 1, 500) ?? 1,
    min: int(q.get('min'), 0, 100000), max: int(q.get('max'), 1, 100000), beds: int(q.get('beds'), 0, 10) ?? 0, am: (q.get('am') ?? '').split(',').filter((a) => /^[a-z0-9 -]{2,30}$/i.test(a)).slice(0, 8), sort: pick(q.get('sort'), SORTS.map((s) => s.value), 'best') };
}
/** Only what differs from the defaults, so a plain search has a plain address. */
export function filterQuery(f: Filters): string {
  const q = new URLSearchParams();
  for (const k of ['type', 'city', 'from', 'to', 'guests', 'min', 'max', 'beds', 'sort'] as const) if (f[k] !== NO_FILTERS[k] && f[k] !== null && f[k] !== '') q.set(k, String(f[k]));
  if (f.am.length) q.set('am', f.am.join(','));
  const s = q.toString();
  return s ? `?${s}` : '';
}
export const activeCount = (f: Filters): number => [f.type !== 'all', f.city !== 'all', !!f.from && !!f.to, f.guests > 1, f.min !== null || f.max !== null, f.beds > 0].filter(Boolean).length + f.am.length;

const tests = (f: Filters, taken: ReadonlySet<string>): Array<(l: ListCard) => boolean> => [
  (l) => f.type === 'all' || l.category === f.type, (l) => f.city === 'all' || l.market === f.city, (l) => f.guests <= 1 || l.max_guests >= f.guests,
  (l) => f.min === null || (l.price_cents !== null && l.price_cents >= f.min * 100), (l) => f.max === null || (l.price_cents !== null && l.price_cents <= f.max * 100), (l) => f.beds === 0 || (l.bedrooms ?? 0) >= f.beds,
  (l) => !taken.has(l.slug), ...f.am.map((a) => (l: ListCard) => l.amenities.some((x) => amenity(x).label === amenity(a).label))
];
export function filterCards<T extends ListCard>(all: T[], f: Filters, taken: ReadonlySet<string> = new Set()): T[] {
  const t = tests(f, taken), hits = all.filter((l) => t.every((ok) => ok(l)));
  const by: Record<string, (a: ListCard, b: ListCard) => number> = { low: (a, b) => (a.price_cents ?? 1e9) - (b.price_cents ?? 1e9), high: (a, b) => (b.price_cents ?? -1) - (a.price_cents ?? -1), guests: (a, b) => b.max_guests - a.max_guests };
  return by[f.sort] ? [...hits].sort(by[f.sort]) : hits;
}
/** With no match: the places that miss the fewest of the filters (never a different category, nor one taken on the dates). */
export function closest<T extends ListCard>(all: T[], f: Filters, taken: ReadonlySet<string> = new Set(), n = 3): T[] {
  const t = tests(f, taken);
  return all.filter((l) => (f.type === 'all' || l.category === f.type) && !taken.has(l.slug)).map((l, i) => ({ l, i, miss: t.filter((ok) => !ok(l)).length })).sort((a, b) => a.miss - b.miss || a.i - b.i).slice(0, n).map((x) => x.l);
}
/** Amenities to offer as filters: the ones on at least one place, most common first. */
export function amenityOptions(all: ListCard[], n = 8): string[] {
  const c = new Map<string, number>();
  for (const l of all) for (const a of new Set(l.amenities.map((x) => amenity(x).label))) c.set(a, (c.get(a) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([a]) => a);
}
/** Places like this one on its page: same category first by shared traits (type of place, city, size, price). */
export function similarTo<T extends Card & { city_id?: string | null; property_type?: string | null }>(l: T, all: T[], n = 3): T[] {
  const score = (x: T) => (x.property_type && x.property_type === l.property_type ? 3 : 0) + (x.city_id && x.city_id === l.city_id ? 3 : x.market === l.market ? 1 : 0) + (x.max_guests >= l.max_guests ? 1 : 0)
    + (Math.abs((x.bedrooms ?? 0) - (l.bedrooms ?? 0)) <= 1 ? 1 : 0) + (Math.abs(x.price_cents - l.price_cents) <= l.price_cents * 0.3 ? 1 : 0);
  return all.filter((x) => x.slug !== l.slug && x.category === l.category && x.is_sample === l.is_sample).map((x, i) => ({ x, i, s: score(x) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map((o) => o.x);
}
/** A list of slugs in a web address or in storage: clean, each once, 60 at most. */
export const cleanSlugs = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).filter((s): s is string => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{1,99}$/.test(s)))].slice(0, 60);
