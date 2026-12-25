import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { breadcrumbs, type Node } from '@almash/kit/seo';
import { factLines } from '@almash/kit/supply';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { ClaimForm, DatesForm } from '@/features/supply/forms';
import { CardGrid, Crumbs, FindShell, OfferTags } from '@/features/supply/ui';
import { CREDIT, descriptionOf, KINDS, offerWord, placeText, priceText, REGIONS, styleWord, titleOf, type PublicKind } from '@/features/supply/words';
import { SITE } from '@/lib/site-seo';
import { businessPage, findList } from '@/server/supply';
import { torontoToday } from '@/lib/toronto-day';

// One local business: what it rents, a price it states itself, its own website, and a form that asks it for dates. The street
// and email are never shown; the public phone only when it has no website and we cannot reach it ourselves. Until the business claims the page, the page says so.
type Props = { params: Promise<{ slug: string }> };
const load = cache(async (slug: string) => { const b = await businessPage(slug); if (!b || !b.items.length) notFound(); return b; });
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'America/Toronto' });
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = await load((await params).slug), k = b.items[0]!.kind, place = placeText(b.town, b.region);
  return meta({ title: titleOf(`${b.name}, ${place}`, `${b.name}, ${b.town ?? b.region}`, `${b.name}: ${KINDS[k].plural}`, b.name), path: `/find/b/${b.slug}`, noindex: !b.rich,
    description: descriptionOf(`${b.name} in ${place}: ${styleWord(b.style).toLowerCase()}${b.offers.length ? ` with ${b.offers.slice(0, 4).map((o) => offerWord(o).toLowerCase()).join(', ')}` : ''}. See what they offer and how to ask for your dates.`) });
}
export default async function BusinessPage({ params }: Props) {
  const b = await load((await params).slug), first = b.items[0]!.kind, words = KINDS[first], place = placeText(b.town, b.region), region = b.region.toLowerCase();
  const near = b.lat === null || b.lng === null ? [] : (await findList({ kind: first, lat: Number(b.lat), lng: Number(b.lng), size: 7 }).catch(() => null))?.items.filter((c) => c.slug !== b.slug).slice(0, 6) ?? [];
  const trail: Array<[string, string?]> = [['Home', '/'], ['Local businesses', '/find'], [words.plural, `/find/${words.path}`], [REGIONS[b.region] ?? b.region, `/find/${words.path}/${region}`], ...(b.town && b.town_slug ? [[b.town, `/find/${words.path}/${region}/${b.town_slug}`] as [string, string]] : []), [b.name]];
  const node: Node = { '@type': first === 'stay' ? 'LodgingBusiness' : 'LocalBusiness', name: b.name, url: `${SITE.origin}/find/b/${b.slug}`, address: { '@type': 'PostalAddress', ...(b.town ? { addressLocality: b.town } : {}), addressRegion: b.region, addressCountry: 'CA' }, ...(b.website ? { sameAs: [b.website] } : {}) };
  const taken = b.items.filter((i) => i.single && i.taken.length), today = torontoToday(), facts = factLines(b.facts);
  return (<FindShell>
    <JsonLd nodes={[breadcrumbs(SITE, trail.map(([n, h]) => (h ? [n, h] : [n]) as [string, string]), `/find/b/${b.slug}`), node]} />
    <Crumbs trail={trail} />
    <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-2 [overflow-wrap:anywhere]">{b.name}</h1>
    <p className="text-lg text-gray-700 mb-6">{styleWord(b.style)} in {place}</p>
    {b.offers.length > 0 && <div className="mb-6"><OfferTags keys={b.offers} /></div>}
    {facts.length > 0 && <dl aria-label="Good to know" className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3 mb-8 max-w-4xl">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-gray-600">{k}</dt><dd className="text-[#0A0A0A] [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>}
    {b.about && <p className="text-gray-700 whitespace-pre-line mb-8 max-w-3xl">{b.about}</p>}
    <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] mb-12">
      <section aria-label="What they offer" className="grid gap-6 content-start">{b.items.map((i) => (
        <article key={i.id} className="border border-gray-200">
          {i.photos.length > 0 && <div className="flex overflow-x-auto snap-x">{i.photos.map((p, n) => (
          // eslint-disable-next-line @next/next/no-img-element -- a stored photo served by our own route
          <img key={p} src={p} alt={`${i.title}, photo ${n + 1}`} loading={n ? 'lazy' : 'eager'} width={960} height={640} className="w-full shrink-0 snap-center aspect-[3/2] object-cover" />))}</div>}
          <div className="p-5 grid gap-2"><h2 className="text-xl font-semibold text-[#0A0A0A]">{i.title === b.name ? KINDS[i.kind].plural : i.title}</h2>
            {priceText(i.price_cents, i.price_unit) ? <p className="font-semibold">{priceText(i.price_cents, i.price_unit)}{i.from_site && i.price_seen_at ? <span className="font-normal text-sm text-gray-600"> on their website, {day(i.price_seen_at)}</span> : null}</p> : <p className="text-gray-700">Ask for the price with your dates.</p>}
            {i.capacity && <p className="text-sm text-gray-700">Up to {i.capacity} people</p>}
            {i.description && <p className="text-gray-700 whitespace-pre-line">{i.description}</p>}</div>
        </article>))}
        {taken.map((i) => <p key={i.id} className="text-sm text-gray-600">Taken{b.items.length > 1 ? ` (${i.title})` : ''}: {i.taken.filter(([, to]) => to > today).slice(0, 12).map(([from, to]) => { const last = new Date(Date.parse(`${to}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10); return from === last ? day(from) : `${day(from)} to ${day(last)}`; }).join(', ')}.</p>)}
        {b.direct && b.website && <p><a href={b.website} rel="nofollow noopener ugc" target="_blank" className="underline font-medium">Visit their own website</a></p>}
      </section>
      <section aria-label="Ask for dates">
        {!b.direct && <div className="border border-[#0A0A0A] p-5 mb-6"><p className="font-semibold text-[#0A0A0A] mb-1">{b.name} does not take requests on BOOOK yet.</p>
          <p className="text-gray-700 mb-4">The quickest way is to contact them {b.website ? 'on their own website' : 'by phone'}.</p>
          {b.website ? <a href={b.website} rel="nofollow noopener ugc" target="_blank" className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium">Go to their website</a> : b.phone && <a href={`tel:${b.phone}`} className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium">Call {b.phone}</a>}</div>}
        <h2 className="text-2xl font-semibold mb-3">{b.direct ? 'Ask for your dates' : 'Or let our team ask for you'}</h2><DatesForm direct={b.direct} items={b.items.map((i) => ({ id: i.id, title: i.title === b.name ? KINDS[i.kind as PublicKind].plural : i.title }))} stay={first === 'stay'} /></section>
    </div>
    {near.length > 0 && <section className="mb-12"><h2 className="text-2xl font-semibold mb-4">Similar ones nearby</h2><CardGrid items={near} /></section>}
    {!b.claimed && <section className="border border-gray-200 p-5 mb-8"><h2 className="text-xl font-semibold mb-1">Is this your business?</h2><p className="text-gray-700 mb-4">We made this page from public facts. {b.name} does not manage it yet. Take it over to add photos, prices and your calendar, or ask us to remove it. Both are free.</p><ClaimForm slug={b.slug} /></section>}
    {b.from_map && <p className="text-xs text-gray-600">{CREDIT}{b.checked_at ? ` Checked ${day(b.checked_at)}.` : ''}</p>}
  </FindShell>);
}
