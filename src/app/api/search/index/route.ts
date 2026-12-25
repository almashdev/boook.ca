import { FIXED, listingItem } from '@/features/search/items';
import { placeIndex } from '@/lib/seo-grid/places';
import { BOOOK } from '@/lib/seo-grid/defs';
import { promoted } from '@/lib/offer';
import { catalogue } from '@/server/public';

// The list the header search ranks in the browser (kit search): the same for everyone, so it is cached for 5 minutes.
export const dynamic = 'force-dynamic';
export async function GET(): Promise<Response> {
  const listings = await catalogue().catch(() => []);
  const areas = placeIndex().all.filter((p) => p.feature === 'city' && BOOOK.serve(p).served).map((p) => ({ g: 'areas', h: `/in/${p.slug}`, t: p.name, s: 'Stays, cars, boats and more here', w: 'city' }));
  return Response.json({ items: [...listings.filter(promoted).map(listingItem), ...FIXED, ...areas] }, { headers: { 'cache-control': 'public, max-age=300' } });
}
