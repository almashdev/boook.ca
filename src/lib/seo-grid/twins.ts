import { REGIONS } from '../../features/supply/words.ts';
import { slugify } from './engine.ts';
import { placeBySlug, type Place } from './places.ts';

// The page with real listings or businesses beside a grid page that answers the same words (docs/seo/keywords.md): the grid page links to it,
// both are offered to search. /find/jet-skis/on/barrie beside /boats/jet-ski/in/<Barrie>, and /rentals/loft/toronto beside
// /stays/loft/in/<Toronto>. This file only says which address would be the twin; server/one-page.ts knows whether it is there.
const CODE = new Map(Object.entries(REGIONS).map(([code, name]) => [name, code.toLowerCase()]));
/** "on" or "on/barrie", the way the pages under /find write a place; "" for Canada; null when they have no page for it. */
export const findPlace = (p: Place): string | null => {
  if (p.feature === 'country') return '';
  const code = CODE.get(p.feature === 'region' ? p.name : p.regionName); if (!code) return null;
  return p.feature === 'region' ? code : p.feature === 'city' ? `${code}/${slugify(p.name)}` : null;
};
const RENTAL: Record<string, string> = { 'basement-suite': 'basement-apartment' };
export function twinOf(path: string): string | null {
  const m = /^\/(boats\/jet-ski|stays\/([a-z-]+)(\/any-size\/monthly)?)(?:\/in\/([a-z0-9-]+))?$/.exec(path); if (!m) return null;
  const place = m[4] ? placeBySlug(m[4]) : null; if (m[4] && !place) return null;
  if (m[1] === 'boats/jet-ski') { const at = place ? findPlace(place) : ''; return at === null ? null : `/find/jet-skis${at && `/${at}`}`; }
  return place?.feature === 'city' ? `/rentals/${RENTAL[m[2]!] ?? m[2]}${m[3] ? '/monthly' : ''}/${slugify(place.name)}` : null;
}
