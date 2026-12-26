import { makeCtx, placeBoard } from '@almash/kit/place-data';
import Link from 'next/link';
import { VizBoard, type VizSection } from '@almash/kit/seo-viz';
import '@almash/kit/seo-viz/viz.css';
import { clock12 } from '@/lib/dates';
import { blocksOf } from '@/lib/seo-grid/blocks';
import { placeIndex, placeOf } from '@/lib/seo-grid/places';

// The neighbourhood data cards on a grid page for a place (REQ-081, REQ-082): the shared kit layer. A block with no real, cited
// data for the place is left out, so a place with no figures shows nothing here.
const ref = (p: { slug: string; name: string; lat: number | null; lng: number | null; feature: string; parent: string | null }) => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, kind: p.feature, parent: p.parent });

// The shared layer writes 17:04, 4.2 C and km2: here they read as people say them.
const words = (s: string) => s.replace(/^(\d{1,2}:\d{2})$/, (t) => clock12(t)).replace(/^(-?\d+(?:\.\d+)?) C$/, '$1 °C').replace(/\bkm2\b/g, 'km²');
const readable = (s: VizSection): VizSection => ({ ...s,
  ...(s.table ? { table: { ...s.table, rows: s.table.rows.map((r) => r.map((c) => (typeof c === 'string' ? words(c) : c))) } } : {}),
  ...(s.stats ? { stats: s.stats.map((x) => ({ ...x, ...(x.unit ? { unit: words(x.unit) } : {}) })) } : {}),
  ...(s.chart ? { chart: { ...s.chart, bars: s.chart.bars.map((b) => ({ ...b, ...(b.text ? { text: words(b.text) } : {}) })) } } : {}) });

export function PlaceBoard({ path }: { path: string }) {
  const place = placeOf(path);
  if (!place) return null;
  const { sections, sources } = placeBoard(makeCtx(ref(place), placeIndex().nearby(place, 12).map((n) => ref(n.place))), blocksOf(path));
  if (!sections.length) return null;
  return (
    <section aria-label={`Facts about ${place.name}`} className="mb-12">
      <VizBoard sections={sections.map(readable)} />
      {!path.startsWith('/in/') && <p className="mt-3"><Link href={`/in/${place.slug}`} className="underline font-medium">More about {place.name}: people, homes, weather and holidays</Link></p>}
      {sources.length > 0 && <p className="text-xs text-gray-500 mt-3">Sources: {sources.map((s) => s.name).join('; ')}.</p>}
    </section>
  );
}
