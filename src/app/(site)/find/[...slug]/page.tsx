import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { breadcrumbs } from '@almash/kit/seo';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { CardGrid, Crumbs, KindTabs, FindShell } from '@/features/supply/ui';
import { CREDIT, descriptionOf, KINDS, kindOf, rangeText, REGIONS, titleOf, type PublicKind } from '@/features/supply/words';
import { SITE } from '@/lib/site-seo';
import { earned } from '@/server/earned';
import { findList, findPrices, findRegions, findTowns } from '@/server/supply';

// /find/<kind>, /find/<kind>/<province>, /find/<kind>/<province>/<town>. A place with nothing in it answers 404; a place
// with fewer than three businesses, a kind with none, and every page after the first are not offered to search engines.
const LICENCE: [string, string] = ['/guides/boat-and-jet-ski-licence-ontario', 'The licence and age rules for boats and jet skis'];
const READ: Record<PublicKind, Array<[string, string]>> = {
  stay: [['/stays', 'Kinds of stays and what to ask'], ['/guides/toronto-short-term-rental-rules', 'Toronto\'s short-term rental rules']], boat: [LICENCE, ['/boats', 'Kinds of boats and what to ask']],
  jet_ski: [LICENCE, ['/boats', 'Kinds of boats and what to ask']], chauffeur: [['/chauffeur', 'Chauffeur services by trip and car']]
};
type Props = { params: Promise<{ slug: string[] }>; searchParams: Promise<{ page?: string }> };
async function load({ params, searchParams }: Props) {
  const [k, r, t, ...rest] = (await params).slug, kind = kindOf(k ?? ''), region = r?.toUpperCase();
  if (!kind || rest.length || (region && (!REGIONS[region] || r !== r!.toLowerCase())) || (t && !/^[a-z0-9-]{1,80}$/.test(t))) notFound();
  const page = Math.max(1, Math.min(500, Number.parseInt((await searchParams).page ?? '1', 10) || 1));
  const [found, places, prices] = await Promise.all([findList({ kind, region, town: t, page }), t ? [] : region ? findTowns(kind, region) : findRegions(kind), findPrices(kind, region, t)]);
  if ((region && !found.total) || (page > 1 && !found.items.length)) notFound();
  // A province list also carries a town (its first business's), so the place named on the page comes from the address.
  const place = t ? found.town ?? t : region ? REGIONS[region]! : 'Canada', where = t ? `${place}, ${REGIONS[region!]}` : place;
  return { kind, region, town: t, page, found, places, prices, place, where, words: KINDS[kind], path: `/find/${(await params).slug.join('/')}` };
}
export async function generateMetadata(p: Props): Promise<Metadata> {
  const d = await load(p);
  return meta({ title: titleOf(...[d.where, d.place].map((w) => `${d.kind === 'stay' ? 'Small stay rentals' : d.words.plural} in ${w}`)), path: d.path, noindex: d.page > 1 || (d.found.total < (d.region ? 3 : 1) && !(await earned.has(d.path))),
    description: descriptionOf(`${d.words.plural} in ${d.where}: ${d.found.total} local ${d.found.total === 1 ? 'business' : 'businesses'}. ${d.prices[0] ? rangeText(d.prices[0]) : `${d.words.lead}.`} See what each one offers and how to ask for your dates.`) });
}
export default async function FindPage(p: Props) {
  const d = await load(p), { words, found, page } = d;
  const trail: Array<[string, string?]> = [['Home', '/'], ['Local businesses', '/find'], ...(d.region ? [[words.plural, `/find/${words.path}`] as [string, string]] : []), ...(d.town ? [[REGIONS[d.region!]!, `/find/${words.path}/${d.region!.toLowerCase()}`] as [string, string]] : []), [d.town ? found.town ?? d.town : d.region ? d.where : words.plural]];
  return (<FindShell>
    <JsonLd nodes={[breadcrumbs(SITE, trail.map(([n, h]) => (h ? [n, h] : [n]) as [string, string]), d.path)]} />
    <Crumbs trail={trail} />
    <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-4">{words.plural} in {d.where}</h1>
    <p className="text-lg text-gray-700 mb-8 max-w-3xl">{words.lead}. {found.total > 0 ? `${found.total.toLocaleString('en-CA')} here now.` : 'The first ones are being added.'} Open one to see what it offers and how to ask for your dates.</p>
    <KindTabs on={d.kind} />
    {d.prices.length > 0 && <section className="mb-8 border border-gray-200 bg-[#F8F7F5] p-5" data-testid="price-range"><h2 className="text-lg font-semibold mb-2">What it costs in {d.place}</h2>{d.prices.map((r) => <p key={r.unit} className="text-gray-700">{rangeText(r)}</p>)}<p className="text-sm text-gray-600 mt-2">Starting prices, as the businesses show them. Ask for the price of your dates.</p></section>}
    <CardGrid items={found.items} />
    {(found.pages ?? 1) > 1 && <nav aria-label="Pages" className="flex items-center gap-4 mt-8 text-sm">{page > 1 && <Link rel="prev" href={page === 2 ? d.path : `${d.path}?page=${page - 1}`} className="underline">Previous</Link>}<span>Page {page} of {found.pages}</span>{page < found.pages! && <Link rel="next" href={`${d.path}?page=${page + 1}`} className="underline">Next</Link>}</nav>}
    {d.places.length > 0 && <section className="mt-12"><h2 className="text-2xl font-semibold mb-4">{d.region ? `Towns in ${d.where}` : 'By province'}</h2>
      <ul className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] text-sm">{d.places.map((x) => { const slug = 'slug' in x ? `${d.region!.toLowerCase()}/${x.slug}` : x.region.toLowerCase(), name = 'slug' in x ? x.town : REGIONS[x.region] ?? x.region; return <li key={slug}><Link prefetch={false} href={`/find/${words.path}/${slug}`} className="underline">{name}</Link> <span className="text-gray-600">{x.n.toLocaleString('en-CA')}</span></li>; })}</ul></section>}
    <p className="mt-10 flex flex-wrap gap-x-6 gap-y-2">{READ[d.kind].map(([href, label]) => <Link key={href} href={href} className="underline font-medium">{label}</Link>)}</p>
    <p className="mt-4"><Link href="/post-a-listing" className="underline font-medium">Do you rent one out? Add your listing for free.</Link></p>
    <p className="text-xs text-gray-600 mt-10">{CREDIT}</p>
  </FindShell>);
}
