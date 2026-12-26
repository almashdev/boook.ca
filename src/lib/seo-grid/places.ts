// The places of the SEO grid (REQ-071): every country, region, city and neighbourhood of the shared Almash world place set
// (@almash/kit/world-places, GeoNames CC BY 4.0 and OpenStreetMap ODbL for Canadian neighbourhoods). Read once from the
// vendored data files and held in memory; a page for a place is built when it is asked for and nothing is stored per page.
// No database is read here, so a crawler is never answered with a 503 because of a slow query.
import path from 'node:path';
import { GTA } from './defs.ts';
import { loadWorldPlaces, type WorldPlace } from '@almash/kit/world-places';

export type Place = WorldPlace & { regionName: string; countryName: string; parent: string | null;
  /** set when another place of the province has the same name: the nearest larger city, so each page says which one it is about */
  near?: string };
/** How many places the grid serves: Canada, its provinces and the cities that matter most. */
export const GRID_PLACES = 2600;
export interface PlaceIndex {
  all: Place[]; bySlug: Map<string, Place>;
  /** the indexed core: Canada, its provinces and territories, and every Canadian city and neighbourhood with a position and a population */
  core: Place[]; coreSet: Set<string>;
  /** the core places with facts of their own to state: a population and at least 3 measured neighbours (Canada and a province have none, so only their widest pages are indexed) */
  local: Set<string>;
  nearby(p: Place, n?: number): Array<{ place: Place; km: number }>;
  children(p: Place, n?: number): Place[];
  /** the nearest neighbourhoods that have no page of their own (no census population): their names and distances still go on the page (REQ-028, folded in) */
  around(p: Place, n?: number): Array<{ name: string; km: number }>;
}

export const dir = () => path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'world-places');
let cache: PlaceIndex | null = null;
const OSM = 9_000_000_000;
/** The credit line a page owes for the place data it shows. */
export const creditFor = (p: Place): string => (p.geonameId >= OSM ? 'Place data: OpenStreetMap contributors (ODbL).' : 'Place data: GeoNames (CC BY 4.0).');

export function placeIndex(): PlaceIndex {
  if (cache) return cache;
  const set = loadWorldPlaces(dir());
  // REQ-028 (owner Dec 6: "there's no point in having more than 1 billion pages per business", then "do it strategically"): Canada, its
  // provinces, every city we serve (the GTA) and the largest Canadian cities by population, 2,600 places in all (owner Dec 6 08:14: "I think 1 billion pages is too little. Let's keep it at 5 billion pages"). 1.43M pages a place = 3.7B (Ajar stays above Boook).
  const ca = set.all().filter((r) => r.country === 'CA');
  const served = (r: WorldPlace) => r.feature === 'city' && r.admin1 === '08' && GTA.has(r.name.toLowerCase());
  const cities = ca.filter((r) => r.feature === 'city').sort((a, b) => Number(served(b)) - Number(served(a)) || (b.population ?? 0) - (a.population ?? 0) || (a.slug < b.slug ? -1 : 1));
  const top = ca.filter((r) => r.feature === 'country' || r.feature === 'region');
  // every city, then the Canadian neighbourhoods that have a census population (the ones with real facts), largest first
  const hoods = ca.filter((r) => r.feature === 'neighbourhood' && r.population !== null && r.lat !== null).sort((a, b) => (b.population ?? 0) - (a.population ?? 0) || (a.slug < b.slug ? -1 : 1));
  const rows = [...top, ...cities, ...hoods].slice(0, GRID_PLACES);
  const inGrid = new Set(rows.map((r) => r.slug));
  const unserved = ca.filter((r) => r.feature === 'neighbourhood' && !inGrid.has(r.slug) && r.lat !== null && r.lng !== null);
  const countryName = new Map<string, string>(); const countrySlug = new Map<string, string>(); const regionName = new Map<string, string>(); const regionSlug = new Map<string, string>();
  for (const r of rows) {
    if (r.feature === 'country') { countryName.set(r.country, r.name); countrySlug.set(r.country, r.slug); }
    else if (r.feature === 'region') { regionName.set(`${r.country}|${r.admin1}`, r.name); regionSlug.set(`${r.country}|${r.admin1}`, r.slug); }
  }
  const all: Place[] = rows.map((r) => ({
    ...r, countryName: countryName.get(r.country) ?? r.country, regionName: regionName.get(`${r.country}|${r.admin1}`) ?? '',
    parent: r.feature === 'country' ? null : r.feature === 'region' ? countrySlug.get(r.country) ?? null : regionSlug.get(`${r.country}|${r.admin1}`) ?? null
  }));
  const bySlug = new Map(all.map((p) => [p.slug, p]));
  const cell = (lat: number, lng: number) => `${Math.floor(lat * 2)},${Math.floor(lng * 2)}`;
  const grid = new Map<string, Place[]>(); const byParent = new Map<string, Place[]>();
  for (const p of all) {
    if ((p.feature === 'city' || p.feature === 'neighbourhood') && p.lat !== null && p.lng !== null) { const k = cell(p.lat, p.lng); (grid.get(k) ?? grid.set(k, []).get(k)!).push(p); }
    if (p.parent) (byParent.get(p.parent) ?? byParent.set(p.parent, []).get(p.parent)!).push(p);
  }
  const extra = new Map<string, WorldPlace[]>(); for (const q of unserved) { const k = cell(q.lat!, q.lng!); (extra.get(k) ?? extra.set(k, []).get(k)!).push(q); }
  const core = all.filter((p) => p.country === 'CA' && (p.feature === 'country' || p.feature === 'region' || set.hasFacts(p.slug))).sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const rad = Math.PI / 180;
  const km = (a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }) => { const h = Math.sin(((b.lat! - a.lat!) * rad) / 2) ** 2 + Math.cos(a.lat! * rad) * Math.cos(b.lat! * rad) * Math.sin(((b.lng! - a.lng!) * rad) / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h))); };
  const index: PlaceIndex = {
    all, bySlug, core, coreSet: new Set(core.map((p) => p.slug)), local: new Set(),
    nearby(p, n = 8) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<{ place: Place; km: number }> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of grid.get(`${cy + dy},${cx + dx}`) ?? []) if (q !== p && q.slug !== p.slug) found.push({ place: q, km: km(p, q) });
      return found.sort((a, b) => a.km - b.km || (a.place.slug < b.place.slug ? -1 : 1)).slice(0, n);
    },
    children(p, n = 12) { return (byParent.get(p.slug) ?? []).slice(0, n); },
    around(p, n = 12) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<{ name: string; km: number }> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of extra.get(`${cy + dy},${cx + dx}`) ?? []) found.push({ name: q.name, km: km(p, q) });
      return found.sort((a, b) => a.km - b.km || (a.name < b.name ? -1 : 1)).slice(0, n);
    }
  };
  // Quebec has three places called Saint-Isidore: each is told apart by the larger city it is near. A second entry within
  // 10 km is the same town, listed twice by the source: only the larger one is indexed.
  const named = new Map<string, Place[]>();
  for (const p of core) if (p.lat !== null && p.lng !== null) { const k = `${p.regionName}|${p.name}`; (named.get(k) ?? named.set(k, []).get(k)!).push(p); }
  const said = new Set<string>(); // one city tells one place apart: a title may have room for the city only
  for (const same of named.values()) if (same.length > 1) for (const p of same) {
    if (same.some((q) => q !== p && km(p, q) < 10 && (q.population ?? 0) > (p.population ?? 0))) { index.coreSet.delete(p.slug); continue; }
    const by = all.filter((q) => q.lat !== null && q.name !== p.name && q.feature === 'city' && (q.population ?? 0) > Math.max(p.population ?? 0, 5000));
    p.near = by.filter((q) => km(p, q) <= 80 && !said.has(q.name)).sort((x, y) => km(p, x) - km(p, y))[0]?.name;
    if (p.near) said.add(p.near);
  }
  index.core = core.filter((p) => index.coreSet.has(p.slug));
  for (const p of index.core) if ((p.feature === 'city' || p.feature === 'neighbourhood') && p.population !== null && index.nearby(p, 3).length + index.around(p, 3).length >= 3) index.local.add(p.slug);
  return (cache = index);
}
export const placeBySlug = (s: string): Place | null => placeIndex().bySlug.get(s) ?? null;
/** The place an address of the grid is about: the last two parts of "/boats/pontoon/in/canada-ontario-barrie". */
export const placeOf = (path: string): Place | null => { const slug = /\/in\/([^/]+)$/.exec(path)?.[1]; return slug ? placeBySlug(slug) : null; };
/** The label of a place in running text: "Toronto, Ontario", "Ontario, Canada", "Canada". */
export const placeLabel = (p: Place): string => (p.feature === 'country' ? p.name : p.feature === 'region' ? `${p.name}, ${p.countryName}` : `${p.name}${p.near ? ` near ${p.near}` : ''}, ${p.regionName || p.countryName}`);
