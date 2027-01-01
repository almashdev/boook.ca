import { loadWorldPlaces } from '@almash/kit/world-places';
import { retiredPath, retiredPlaces } from '@almash/kit/src/seo/removed-pages.ts';
import { BOOOK } from './defs.ts';
import { resolve, widerPath } from './engine.ts';
import { dir, placeIndex, sameTown } from './places.ts';

// REQ-028 + REQ-029 (kit removed-pages, platform REQ-101): the grid serves Canada, its provinces and the 2,600 places in placeIndex().
// Every other world place (a smaller Canadian town or neighbourhood, a foreign town) answers one permanent redirect to its nearest
// served place; a foreign place with no served parent goes to Canada.
// Worked out once for the whole process: the pages and the routes are two bundles, each with its own copy of this file (REQ-074).
const held = globalThis as { [k: symbol]: ((slug: string) => string | null) | undefined };
const KEY = Symbol.for('boook.retired');
const retired = () => (held[KEY] ??= retiredPlaces(loadWorldPlaces(dir()).all(), (p) => placeIndex().bySlug.has(p.slug), 'canada'));
export const retiredSlug = (slug: string): string | null => sameTown(slug) ?? retired()(slug);

// What Boook stopped doing on Dec 25 2026 (lib/offer.ts): tickets, management, large homes, event comparisons.
const HOME: Record<string, string> = { villa: 'house', mansion: 'house', estate: 'house', estates: 'house', penthouse: 'condo' };
const LARGE = /^(5-bedroom|6-bedroom|7-bedroom-plus)$/;
const EVENTS = new Set(['concerts', 'sports', 'theatre', 'comedy', 'festivals', 'theme-parks', 'boat-tours', 'attractions', 'city-tours', 'conferences', 'nightlife', 'family-shows']);
const ANGLE: Record<string, string> = { listing: 'how-to-list', 'rental-listing': 'how-to-list', pricing: 'pricing', 'rate-setting': 'pricing' };

/** The page that took over from one Boook no longer has, by its words alone (the place in it stays as it was); null when nothing in it was removed. */
export function droppedPath(path: string): string | null {
  const segs = path.replace(/^\/+|\/+$/g, '').split('/'); const root = segs.shift()!; const n = segs.length;
  const place = segs[n - 2] === 'in' ? segs.splice(n - 2) : [];
  const occasion = segs[segs.length - 2] === 'for' ? segs.splice(segs.length - 2) : [];
  const to = (...p: string[]): string => `/${p.filter(Boolean).join('/')}`;
  if (root === 'tickets') return place.length ? to(...place) : '/book';
  if (root === 'manage') return segs[1] ? to('host', HOME[segs[1]] ?? segs[1], ANGLE[segs[0]!] ?? '', ...place) : '/list-your-property';
  if (root === 'host') {
    if (EVENTS.has(segs[0] ?? '')) return '/host';
    const now = [HOME[segs[0] ?? ''] ?? segs[0] ?? '', ...segs.slice(1).filter((s) => s !== 'management' && s !== 'managed-rental')];
    return now.join() === segs.join() ? null : to(root, ...now, ...place);
  }
  if (root === 'stays') {
    const now = segs.map((s, i) => (i === 0 ? HOME[s] ?? s : i === 1 && LARGE.test(s) ? (segs.length > 2 ? 'any-size' : '') : s)).filter(Boolean);
    return now.join() === segs.join() ? null : to(root, ...now, ...occasion, ...place);
  }
  if (root === 'compare' && segs[0] === 'event-types') return '/compare';
  if (root === 'compare' && segs[0] === 'property-types' && segs[1]?.includes('-vs-')) {
    const was = segs[1].split('-vs-'), [a, b] = was.map((s) => HOME[s] ?? s).sort();
    return a === b ? to('stays', a!, ...occasion, ...place) : was.some((s) => HOME[s]) ? to(root, segs[0], `${a}-vs-${b}`, ...occasion, ...place) : null;
  }
  return null;
}

/** Where an address that has no page of its own goes for good: always a page that is there, in one step (REQ-030). Null: a plain 404. */
export function movedTo(path: string): string | null {
  let p = path;
  for (const step of [droppedPath, (x: string) => retiredPath(x, retiredSlug), (x: string) => widerPath(BOOOK, x)]) {
    p = step(p) ?? p;
    if (p === path) continue;
    if (p.split('/').length === 2) return p;
    const r = resolve(BOOOK, p); if (r) return r.moved ?? p;
  }
  return null;
}
