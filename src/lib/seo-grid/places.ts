// The places of the SEO grid (REQ-071): every country, region, city and neighbourhood of the shared Almash world place set
// (@almash/kit/world-places, GeoNames CC BY 4.0 and OpenStreetMap ODbL for Canadian neighbourhoods). Read once from the
// vendored data files and held in memory; a page for a place is built when it is asked for and nothing is stored per page.
// No database is read here, so a crawler is never answered with a 503 because of a slow query.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createWorldPlaces, FILES, parseTsv, type WorldPlace } from '@almash/kit/world-places';

export type Place = WorldPlace & { regionName: string; countryName: string; parent: string | null };
export interface PlaceIndex {
  all: Place[]; bySlug: Map<string, Place>;
  /** the indexed core: Canada, its provinces and territories, and every Canadian city and neighbourhood with a position and a population */
  core: Place[]; coreSet: Set<string>;
  nearby(p: Place, n?: number): Array<{ place: Place; km: number }>;
  children(p: Place, n?: number): Place[];
}

const dir = () => path.join(process.cwd(), 'packages', 'kit', 'data', 'world-places');
let cache: PlaceIndex | null = null;
const OSM = 9_000_000_000;
/** The credit line a page owes for the place data it shows. */
export const creditFor = (p: Place): string => (p.geonameId >= OSM ? 'Place data: OpenStreetMap contributors (ODbL).' : 'Place data: GeoNames (CC BY 4.0).');

export function placeIndex(): PlaceIndex {
  if (cache) return cache;
  // read file by file: the kit loader spreads every row into one push and fails on 170,000 cities
  const rows: WorldPlace[] = [];
  for (const f of FILES) { let buf: Buffer; try { buf = readFileSync(path.join(dir(), `${f}.tsv.gz`)); } catch { continue; } for (const r of parseTsv(gunzipSync(buf).toString('utf8'))) rows.push(r); }
  const set = createWorldPlaces(rows);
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
  const core = all.filter((p) => p.country === 'CA' && (p.feature === 'country' || p.feature === 'region' || set.hasFacts(p.slug))).sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const rad = Math.PI / 180;
  const km = (a: Place, b: Place) => { const h = Math.sin(((b.lat! - a.lat!) * rad) / 2) ** 2 + Math.cos(a.lat! * rad) * Math.cos(b.lat! * rad) * Math.sin(((b.lng! - a.lng!) * rad) / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h))); };
  return (cache = {
    all, bySlug, core, coreSet: new Set(core.map((p) => p.slug)),
    nearby(p, n = 8) {
      if (p.lat === null || p.lng === null) return [];
      const [cy, cx] = [Math.floor(p.lat * 2), Math.floor(p.lng * 2)]; const found: Array<{ place: Place; km: number }> = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of grid.get(`${cy + dy},${cx + dx}`) ?? []) if (q !== p && q.slug !== p.slug) found.push({ place: q, km: km(p, q) });
      return found.sort((a, b) => a.km - b.km || (a.place.slug < b.place.slug ? -1 : 1)).slice(0, n);
    },
    children(p, n = 12) { return (byParent.get(p.slug) ?? []).slice(0, n); }
  });
}
export const placeBySlug = (s: string): Place | null => placeIndex().bySlug.get(s) ?? null;
/** The label of a place in running text: "Toronto, Ontario", "Ontario, Canada", "Canada". */
export const placeLabel = (p: Place): string => (p.feature === 'country' ? p.name : p.feature === 'region' ? `${p.name}, ${p.countryName}` : `${p.name}, ${p.regionName || p.countryName}`);
