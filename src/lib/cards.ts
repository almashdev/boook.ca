// What a card of a place carries, the places like it, and the trip in a web address. Pure; the filters are in browse.ts.
import type { PriceUnit } from './money.ts';

export interface Card { slug: string; category: string; title: string; location: string; market: string; description: string; price_cents: number; price_unit: PriceUnit; max_guests: number;
  images: string[]; available: boolean; is_sample: boolean; bedrooms: number | null; beds: number | null; baths: number | null; amenities: string[]; min_nights?: number }
/** A card of the list on /book. With `url` it opens there: a car on CarmaCars.ca, or a local business's own page. `kind` is the
 *  word on the photo; `credit` says whose photos they are; `example` is a kind of thing to show, marked as an example, when there is no photo. */
export interface ListCard extends Omit<Card, 'price_cents'> { price_cents: number | null; url?: string; cta?: string; kind?: string; credit?: string; example?: string }
export const toCard = (l: Card): Card => ({ slug: l.slug, category: l.category, title: l.title, location: l.location, market: l.market, description: l.description, price_cents: l.price_cents, price_unit: l.price_unit,
  max_guests: l.max_guests, images: l.images.slice(0, 1), available: l.available, is_sample: l.is_sample, bedrooms: l.bedrooms, beds: l.beds, baths: l.baths, amenities: l.amenities, min_nights: l.min_nights });

export const CATEGORY_LABELS: Record<string, string> = { property: 'Property', vehicle: 'Vehicle', boat: 'Boat', club: 'Club & Lounge', event: 'Event', chauffeur: 'Chauffeur' };
/** The dates and the number of guests in a web address, from the list or the home search; anything odd is left out. */
export function readTrip(q: { get(k: string): string | null }): { from: string; to: string; guests: number } {
  const from = isDay(q.get('from')), to = isDay(q.get('to')), g = q.get('guests') ?? '';
  return { from, to: to > from ? to : '', guests: /^\d{1,3}$/.test(g) && Number(g) >= 1 && Number(g) <= 500 ? Number(g) : 1 };
}
/** A day that exists (2026-02-31 does not), or nothing. */
export const isDay = (s: string | null | undefined): string => (s && /^20\d{2}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s ? s : '');
/** Places like this one on its page: same category first by shared traits (type of place, city, size, price). */
export function similarTo<T extends Card & { city_id?: string | null; property_type?: string | null }>(l: T, all: T[], n = 3): T[] {
  const score = (x: T) => (x.property_type && x.property_type === l.property_type ? 3 : 0) + (x.city_id && x.city_id === l.city_id ? 3 : x.market === l.market ? 1 : 0) + (x.max_guests >= l.max_guests ? 1 : 0)
    + (Math.abs((x.bedrooms ?? 0) - (l.bedrooms ?? 0)) <= 1 ? 1 : 0) + (Math.abs(x.price_cents - l.price_cents) <= l.price_cents * 0.3 ? 1 : 0);
  return all.filter((x) => x.slug !== l.slug && x.category === l.category && x.is_sample === l.is_sample).map((x, i) => ({ x, i, s: score(x) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map((o) => o.x);
}
/** A list of slugs in a web address or in storage: clean, each once, 60 at most. */
export const cleanSlugs = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).filter((s): s is string => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{1,99}$/.test(s)))].slice(0, 60);
