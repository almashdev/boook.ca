import { makeCtx, placeBoard } from '@almash/kit/place-data';
import { VizBoard } from '@almash/kit/seo-viz';
import '@almash/kit/seo-viz/viz.css';
import { BOOOK_BLOCKS } from '@/lib/seo-grid/blocks';
import { placeBySlug, placeIndex } from '@/lib/seo-grid/places';

// The neighbourhood data cards on a grid page for a place (REQ-081, REQ-082): the shared kit layer. A block with no real, cited
// data for the place is left out, so a place with no figures shows nothing here.
const ref = (p: { slug: string; name: string; lat: number | null; lng: number | null; feature: string; parent: string | null }) => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, kind: p.feature, parent: p.parent });

export function PlaceBoard({ path }: { path: string }) {
  const slug = /\/in\/([^/]+)$/.exec(path)?.[1]; const place = slug ? placeBySlug(slug) : null;
  if (!place) return null;
  const { sections, sources } = placeBoard(makeCtx(ref(place), placeIndex().nearby(place, 12).map((n) => ref(n.place))), BOOOK_BLOCKS);
  if (!sections.length) return null;
  return (
    <section aria-label={`Facts about ${place.name}`} className="mb-12">
      <VizBoard sections={sections} />
      {sources.length > 0 && <p className="text-xs text-gray-500 mt-3">Sources: {sources.map((s) => s.name).join('; ')}.</p>}
    </section>
  );
}
