import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { breadcrumbs } from '@almash/kit/seo';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { CardGrid, Crumbs, KindTabs, FindShell } from '@/features/supply/ui';
import { CREDIT, descriptionOf, KINDS, kindOf, REGIONS, titleOf } from '@/features/supply/words';
import { SITE } from '@/lib/site-seo';
import { findList, findRegions, findTowns } from '@/server/supply';

// /find/<kind>, /find/<kind>/<province>, /find/<kind>/<province>/<town>. A place with nothing in it answers 404; a place
// with fewer than three businesses, a kind with none, and every page after the first are not offered to search engines.
type Props = { params: Promise<{ slug: string[] }>; searchParams: Promise<{ page?: string }> };
async function load({ params, searchParams }: Props) {
  const [k, r, t, ...rest] = (await params).slug, kind = kindOf(k ?? ''), region = r?.toUpperCase();
  if (!kind || rest.length || (region && (!REGIONS[region] || r !== r!.toLowerCase())) || (t && !/^[a-z0-9-]{1,80}$/.test(t))) notFound();
  const page = Math.max(1, Math.min(500, Number.parseInt((await searchParams).page ?? '1', 10) || 1));
  const [found, places] = await Promise.all([findList({ kind, region, town: t, page }), t ? [] : region ? findTowns(kind, region) : findRegions(kind)]);
  if ((region && !found.total) || (page > 1 && !found.items.length)) notFound();
  const where = t ? `${found.town ?? t}, ${REGIONS[region!]}` : region ? REGIONS[region]! : 'Canada';
  return { kind, region, town: t, page, found, places, where, words: KINDS[kind], path: `/find/${(await params).slug.join('/')}` };
}
export async function generateMetadata(p: Props): Promise<Metadata> {
  const d = await load(p);
  return meta({ title: titleOf(`${d.words.plural} in ${d.where}`, `${d.words.plural} in ${d.found.town ?? d.where}`), path: d.path, noindex: d.page > 1 || d.found.total < (d.region ? 3 : 1),
    description: descriptionOf(`${d.words.plural} in ${d.where}: ${d.found.total} local ${d.found.total === 1 ? 'business' : 'businesses'}. ${d.words.lead}. Ask for your dates for free and they answer you.`) });
}
export default async function FindPage(p: Props) {
  const d = await load(p), { words, found, page } = d;
  const trail: Array<[string, string?]> = [['Home', '/'], ['Local businesses', '/find'], ...(d.region ? [[words.plural, `/find/${words.path}`] as [string, string]] : []), ...(d.town ? [[REGIONS[d.region!]!, `/find/${words.path}/${d.region!.toLowerCase()}`] as [string, string]] : []), [d.town ? found.town ?? d.town : d.region ? d.where : words.plural]];
  return (<FindShell>
    <JsonLd nodes={[breadcrumbs(SITE, trail.map(([n, h]) => (h ? [n, h] : [n]) as [string, string]), d.path)]} />
    <Crumbs trail={trail} />
    <h1 className="text-3xl md:text-5xl font-bold text-[#0A0A0A] mb-4">{words.plural} in {d.where}</h1>
    <p className="text-lg text-gray-700 mb-8 max-w-3xl">{words.lead}. {found.total > 0 ? `${found.total.toLocaleString('en-CA')} here now.` : 'The first ones are being added.'} Ask for your dates for free; if one cannot do it, we ask a similar one nearby.</p>
    <KindTabs on={d.kind} />
    <CardGrid items={found.items} />
    {(found.pages ?? 1) > 1 && <nav aria-label="Pages" className="flex items-center gap-4 mt-8 text-sm">{page > 1 && <Link rel="prev" href={page === 2 ? d.path : `${d.path}?page=${page - 1}`} className="underline">Previous</Link>}<span>Page {page} of {found.pages}</span>{page < found.pages! && <Link rel="next" href={`${d.path}?page=${page + 1}`} className="underline">Next</Link>}</nav>}
    {d.places.length > 0 && <section className="mt-12"><h2 className="text-2xl font-semibold mb-4">{d.region ? `Towns in ${d.where}` : 'By province'}</h2>
      <ul className="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 text-sm">{d.places.map((x) => { const slug = 'slug' in x ? `${d.region!.toLowerCase()}/${x.slug}` : x.region.toLowerCase(), name = 'slug' in x ? x.town : REGIONS[x.region] ?? x.region; return <li key={slug}><Link prefetch={false} href={`/find/${words.path}/${slug}`} className="underline">{name}</Link> <span className="text-gray-600">{x.n}</span></li>; })}</ul></section>}
    <p className="mt-10"><Link href="/post-a-listing" className="underline font-medium">Do you rent one out? Add your listing for free.</Link></p>
    <p className="text-xs text-gray-600 mt-10">{CREDIT}</p>
  </FindShell>);
}
