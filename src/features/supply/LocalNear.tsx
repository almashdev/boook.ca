import Link from 'next/link';
import { placeLabel, type Place } from '@/lib/seo-grid/places';
import { findPlace } from '@/lib/seo-grid/twins';
import { findList, findPrices, NEAR, type Found, type PriceRange } from '@/server/supply';
import { CardGrid } from './ui';
import { CREDIT, KINDS, rangeText, REGIONS, type PublicKind } from './words';

const NONE: Found = { total: 0, items: [], town: null };
interface Shown { found: Found; heading: string; more: { href: string; label: string }; prices?: PriceRange[] }
/** The businesses in the place, else the nearest ones around it. With no place: near Toronto. */
async function around(kind: PublicKind, place: Place | null, size: number): Promise<Shown | null> {
  const { path, plural } = KINDS[kind], at = place ? findPlace(place) : null;
  if (place && at !== null) {
    const [region, town] = at.split('/'), found = await findList({ kind, ...(region ? { region: region.toUpperCase() } : {}), ...(town ? { town } : {}), size }).catch(() => NONE);
    if (found.total > 0) return { found, prices: await findPrices(kind, region?.toUpperCase(), town), heading: `${plural} in ${placeLabel(place)}`, more: { href: `/find/${path}${at && `/${at}`}`, label: found.total === 1 ? `${plural} in ${place.name}` : `All ${found.total.toLocaleString('en-CA')} ${plural.toLowerCase()} in ${place.name}` } };
  }
  if (place && (place.lat === null || place.lng === null || place.feature === 'region' || place.feature === 'country')) return null;
  const found = await findList({ kind, ...(place ? { lat: place.lat!, lng: place.lng! } : NEAR), size }).catch(() => NONE), region = found.items[0]?.region;
  return region ? { found, heading: `${plural} near ${place ? place.name : 'Toronto'}`, more: { href: `/find/${path}/${region.toLowerCase()}`, label: `All ${plural.toLowerCase()} in ${REGIONS[region] ?? region}` } } : null;
}

/** The real local businesses of a kind, the ones that say the most first. Nothing at all when there are none. */
export async function LocalNear({ kinds, place = null, size = 12 }: { kinds: PublicKind[]; place?: Place | null; size?: number }) {
  const shown = (await Promise.all(kinds.map((k) => around(k, place, size)))).filter((x) => x !== null);
  if (!shown.length) return null;
  return (<div className="mb-12 grid gap-10">
    {shown.map(({ found, heading, more, prices = [] }) => (<section key={heading}>
      <h2 className="text-2xl font-semibold text-[#0A0A0A] mb-4">{heading}</h2>
      {prices.length > 0 && <div className="mb-4 text-gray-700" data-testid="place-prices">{prices.map((r) => <p key={r.unit}>{rangeText(r)}</p>)}<p className="text-sm text-gray-600">Starting prices.</p></div>}
      <CardGrid items={found.items} />
      <p className="mt-4"><Link href={more.href} className="underline font-medium">{more.label}</Link></p>
    </section>))}
    <p className="text-xs text-gray-600">{CREDIT}</p>
  </div>);
}
