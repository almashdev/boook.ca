import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { LookWatch } from '@almash/kit/leads/capture';
import { breadcrumbs, type Node } from '@almash/kit/seo';
import { factLines } from '@almash/kit/supply';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { ShareButton } from '@/features/app-shell/ShareButton';
import { Gallery } from '@/features/site/Gallery';
import { Photo } from '@/features/site/Photo';
import { FactGrid } from '@/features/site/PageParts';
import { ShareLink } from '@/features/site/ShareLink';
import { AskFor, AskProvider, ItemCalendar, type AskItem } from '@/features/supply/ask';
import { ClaimForm, DatesForm } from '@/features/supply/forms';
import { calendarWords, itemFacts, itemName, priceOfItem } from '@/features/supply/page-words';
import { CardGrid, Crumbs, OfferTags } from '@/features/supply/ui';
import { CREDIT, descriptionOf, KINDS, offerInText, placeText, REGIONS, styleWord, titleOf } from '@/features/supply/words';
import { day } from '@/lib/dates';
import { EXAMPLE, exampleCredit, exampleNote, exampleOf } from '@/lib/examples';
import { SITE } from '@/lib/site-seo';
import { businessPage, nearBusiness, type PageItem } from '@/server/supply';
import { pickedWords, readPick } from '@/lib/pick';
import { pickKinds } from '@/server/pick';
import { torontoToday } from '@/lib/toronto-day';
import { KindBar } from '@/features/site/KindBar';

// One local business (REQ-122): photos it gave us, its price with where we saw it, a calendar, the details and
// a request form. Guests never get its website, phone, email or street: every request goes through us, and nothing suggests reaching the
// business (REQ-140).
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const load = cache(async (slug: string) => { const b = await businessPage(slug); if (!b || !b.items.length) notFound(); return b; });
export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const b = await load((await params).slug), k = b.items[0]!.kind, place = placeText(b.town, b.region);
  return meta({ title: titleOf(`${b.name}, ${place}`, `${b.name}, ${b.town ?? b.region}`, `${b.name}: ${KINDS[k].plural}`, b.name), path: `/find/b/${b.slug}`,
    description: descriptionOf(`${b.name} in ${place}: ${styleWord(b.style).toLowerCase()}${b.offers.length ? ` with ${b.offers.slice(0, 4).map((o) => offerInText(o)).join(', ')}` : ''}. See what they offer and request your dates.`) });
}
/** No picture of theirs: an example that says so on the picture and under it. */
function NoPhotos({ item: { id, kind, style }, name }: { item: PageItem; name: string }) {
  const like = exampleOf(id, kind, style);
  return (<figure className="mb-6" data-testid="example-photo">
    <div className="relative aspect-[4/3] md:aspect-video overflow-hidden bg-[#F5F3F0]"><Photo src={like.src} plain priority note={EXAMPLE} alt={`${EXAMPLE}: ${styleWord(style)}`} sizes="(max-width: 1024px) 100vw, 60vw" /></div>
    <figcaption className="mt-2 text-sm text-gray-700 [overflow-wrap:anywhere]">{exampleNote(name)} <a href={like.page} rel="nofollow noopener" className="underline text-gray-600">{exampleCredit(like)}</a></figcaption></figure>);
}
const h2 = 'text-xl font-bold text-[#0A0A0A] mb-3';
export default async function BusinessPage({ params, searchParams }: Props) {
  const b = await load((await params).slug), first = b.items[0]!, words = KINDS[first.kind], place = placeText(b.town, b.region), region = b.region.toLowerCase(), many = b.items.length > 1;
  const near = await nearBusiness(b), path = `/find/b/${b.slug}`, shots = b.items.flatMap((i) => i.photos);
  const trail: Array<[string, string?]> = [['Home', '/'], ['Local businesses', '/find'], [words.plural, `/find/${words.path}`], [REGIONS[b.region] ?? b.region, `/find/${words.path}/${region}`], ...(b.town && b.town_slug ? [[b.town, `/find/${words.path}/${region}/${b.town_slug}`] as [string, string]] : []), [b.name]];
  const node: Node = { '@type': first.kind === 'stay' ? 'LodgingBusiness' : 'LocalBusiness', name: b.name, url: `${SITE.origin}${path}`, address: { '@type': 'PostalAddress', ...(b.town ? { addressLocality: b.town } : {}), addressRegion: b.region, addressCountry: 'CA' }, ...(b.about ? { description: b.about } : {}), ...(shots.length ? { image: shots.slice(0, 6).map((p) => new URL(p, SITE.origin).href) } : {}) };
  const ask: AskItem[] = b.items.map((i) => ({ id: i.id, title: itemName(b, i), kind: i.kind as AskItem['kind'], stay: i.kind === 'stay', price: priceOfItem(i).price, taken: i.taken, known: i.calendar, note: calendarWords(i) }));
  const facts = many ? factLines(b.facts) : itemFacts(b, first), rules = (i: PageItem) => i.details.rules && <div className="mb-6"><h3 className="font-semibold text-[#0A0A0A] mb-1">House rules</h3><p className="text-gray-700 whitespace-pre-line [overflow-wrap:anywhere]">{i.details.rules}</p></div>;
  const photos = (i: PageItem) => (i.photos.length ? <Gallery images={i.photos} alt={itemName(b, i)} from={i.photo_from} /> : <NoPhotos item={i} name={b.name} />);
  const q = await searchParams, want = readPick({ ...q, kind: q.pick }, torontoToday()), picked = want.kind ? (await pickKinds().catch(() => [])).find((k) => k.code === want.kind) : undefined, item = b.items.find((i) => i.id === q.item)?.id ?? first.id;
  return (<div className="min-h-dvh bg-white pt-24 pb-28 lg:pb-16"><div className="container mx-auto px-6">
    <LookWatch about={path} />
    <JsonLd nodes={[breadcrumbs(SITE, trail.map(([n, h]) => (h ? [n, h] : [n]) as [string, string]), path), node]} />
    <Crumbs trail={trail} />
    <h1 className="text-3xl md:text-4xl font-bold text-[#0A0A0A] mb-2 [overflow-wrap:anywhere]">{b.name}</h1>
    <p className="text-lg text-gray-700 mb-4">{styleWord(b.style)} in {place}</p>
    <div className="flex flex-wrap gap-3 mb-6"><ShareLink title={b.name} path={path} /><ShareButton title={b.name} path={path} /></div>
    {picked && <p data-testid="picked" className="mb-6 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-4 text-[#0A0A0A]">{pickedWords(picked.label)} <Link href={`/pick?kind=${picked.code}`} className="underline">Change what you picked</Link></p>}
    <AskProvider items={ask} today={torontoToday()} start={picked && { item, from: want.from, to: want.to }}>
    <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-10 mb-12">
      <div className="min-w-0">
        {!many && photos(first)}
        {!many && first.title !== b.name && <h2 className="text-2xl font-bold text-[#0A0A0A] mb-3 [overflow-wrap:anywhere]">{first.title}</h2>}
        {!many && first.description && <p className="text-lg text-gray-700 leading-relaxed whitespace-pre-line mb-8 [overflow-wrap:anywhere]">{first.description}</p>}
        {many && <section aria-label="What they offer" className="grid grid-cols-[minmax(0,1fr)] gap-8 mb-10">{b.items.map((i) => { const p = priceOfItem(i), own = itemFacts(b, i); return (
          <article key={i.id} className="border border-gray-200 p-4 sm:p-6">{photos(i)}
            <h2 className="text-2xl font-bold text-[#0A0A0A] mb-1 [overflow-wrap:anywhere]">{itemName(b, i)}</h2>
            <p className="text-xl font-bold">{p.price}</p><p className="text-sm text-gray-600 mb-4">{p.note}</p>
            {i.description && <p className="text-gray-700 whitespace-pre-line mb-6 [overflow-wrap:anywhere]">{i.description}</p>}
            {own.length > 0 && <div className="mb-6"><FactGrid rows={own} label={`Details of ${itemName(b, i)}`} /></div>}{rules(i)}
            <div className="max-w-md mb-4"><ItemCalendar id={i.id} /></div><AskFor id={i.id} /></article>); })}</section>}
        {(facts.length > 0 || b.offers.length > 0) && <section className="mb-8"><h2 className={h2}>The details</h2>{facts.length > 0 && <div className="mb-4"><FactGrid rows={facts} label="Good to know" /></div>}
          {b.offers.length > 0 && <><h3 className="font-semibold text-[#0A0A0A] mb-2">What they have</h3><OfferTags keys={b.offers} /></>}
</section>}
        {!many && rules(first)}
        {b.about && <p className="text-gray-700 whitespace-pre-line mb-8 [overflow-wrap:anywhere]">{b.about}</p>}
      </div>
      <aside id="request" aria-label="Price and dates" className="min-w-0 lg:sticky lg:top-24 self-start scroll-mt-20">
        {!many && <div className="border border-gray-200 border-b-0 p-5"><p className="text-2xl font-bold text-[#0A0A0A]">{priceOfItem(first).price}</p><p className="text-sm text-gray-600">{priceOfItem(first).note}</p></div>}
        <h2 className="text-xl font-bold text-[#0A0A0A] px-5 py-4 border-x border-gray-200">Request your dates</h2><DatesForm guests={picked && want.guests} kind={picked?.code} />
      </aside>
    </div>
    </AskProvider>
    {near.length > 0 && <section className="mb-12"><h2 className="text-2xl font-bold mb-4">Similar ones nearby</h2><CardGrid items={near} /></section>}
    {!b.claimed && <section className="border border-gray-200 p-5 mb-8"><h2 className="text-xl font-semibold mb-1">Is this your business?</h2><p className="text-gray-700 mb-4">Claim this page to add photos, prices and your calendar. It is free and takes about 3 minutes.</p><p className="mb-4"><Link href={`/claim?b=${b.slug}`} rel="nofollow" className="inline-flex items-center min-h-11 px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold">Claim this business</Link></p><details><summary className="cursor-pointer underline py-2">Remove my photos or this page</summary><div className="pt-3"><ClaimForm slug={b.slug} /></div></details></section>}
    <KindBar className="mt-8 mb-6" />
    {b.from_map && <p className="text-xs text-gray-600">{CREDIT}{b.checked_at ? ` Checked ${day(b.checked_at)}.` : ''}</p>}
  </div></div>);
}
