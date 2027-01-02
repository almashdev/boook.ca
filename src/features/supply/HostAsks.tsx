import Link from 'next/link';
import { findPlace } from '@/lib/seo-grid/twins';
import type { Place } from '@/lib/seo-grid/places';
import { findPrices } from '@/server/supply';
import { KINDS, rangeText, REGIONS, type PublicKind } from './words';

/** What listings ask, on an owner's earnings or pricing page: of the town, else the province, else all of Canada.
 * Nothing when fewer than three listings show a price (0156). */
export async function HostAsks({ kind, place = null }: { kind: PublicKind; place?: Place | null }) {
  const [region, town] = (place ? findPlace(place) ?? '' : '').split('/').filter(Boolean);
  const code = region?.toUpperCase();
  const tries: Array<[string | undefined, string | undefined, string]> = [...(town ? [[code, town, place!.name] as [string, string, string]] : []), ...(code ? [[code, undefined, REGIONS[code]!] as [string, undefined, string]] : []), [undefined, undefined, 'Canada']];
  for (const [r, t, where] of tries) {
    const prices = await findPrices(kind, r, t);
    if (prices.length) return (
      <section className="mb-10 border border-gray-200 bg-[#F8F7F5] p-5" data-testid="host-asks">
        <h2 className="text-xl font-semibold text-[#0A0A0A] mb-2">What {KINDS[kind].plural.toLowerCase()} in {where} ask</h2>
        {prices.map((p) => <p key={p.unit} className="text-gray-700">{rangeText(p)}</p>)}
        <p className="text-sm text-gray-600 mt-2">These are starting prices that listings show. <Link href={`/find/${KINDS[kind].path}${r ? `/${r.toLowerCase()}` : ''}${t ? `/${t}` : ''}`} className="underline">See the listings</Link></p>
      </section>);
  }
  return null;
}
