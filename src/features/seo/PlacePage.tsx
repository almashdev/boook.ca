import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { breadcrumbs, faq } from '@almash/kit/seo';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { dollars } from '@/lib/money';
import { SITE } from '@/lib/site-seo';
import { gatedPages, nearby, seoPage, type SeoPage } from '@/server/public';

// Place pages: "<type> for rent in <place>" and the monthly version. Generated on demand from one database function
// (app.seo_page). Every sentence is this page's own data; a missing fact drops its sentence. A page below the quality
// gate (fewer than 3 real properties or 8 facts) is noindex and in no sitemap; an unknown type or place is a 404.
const fact = (p: SeoPage, label: string) => p.facts.find(([k]) => k === label)?.[1] ?? null;
const heading = (p: SeoPage) => (p.length === 'monthly' ? `Monthly ${p.type.plural.toLowerCase()} in ${p.place.name}` : `${p.type.plural} for rent in ${p.place.name}`);

function questions(p: SeoPage): Array<{ question: string; answer: string }> {
  const plural = p.type.plural.toLowerCase(), where = p.place.name, q: Array<{ question: string; answer: string }> = [];
  const night = fact(p, 'From, per night'), month = fact(p, 'From, per month'), open30 = fact(p, 'Open for the next 30 days'), sleeps = fact(p, 'Largest place sleeps');
  if (night && p.length !== 'monthly') q.push({ question: `How much do ${plural} in ${where} cost per night?`, answer: `Our ${plural} in ${where} start at ${night} per night${fact(p, 'Typical night') ? `, and a typical night is ${fact(p, 'Typical night')}` : ''}, before taxes and fees.` });
  if (month) q.push({ question: `Can I rent one of the ${plural} in ${where} by the month?`, answer: `Yes. Monthly stays start at ${month} per month${fact(p, 'Typical month') ? `, and a typical month is ${fact(p, 'Typical month')}` : ''}.` });
  if (open30) q.push({ question: `How many ${plural} in ${where} are open in the next 30 days?`, answer: `${open30} of our ${p.count} ${plural} in ${where} have every night free for the next 30 days. Others have some nights free: each listing shows its taken nights.` });
  if (sleeps) q.push({ question: `How many guests can stay?`, answer: `The largest of these ${plural} sleeps ${sleeps} guests. Each listing shows its own limit.` });
  return q;
}

export async function placeMetadata(type: string, length: 'monthly' | null, place: string): Promise<Metadata> {
  const p = await seoPage(type, length, place).catch(() => null);
  if (!p) return { title: 'Rentals | BOOOK', robots: { index: false, follow: true } };
  const night = fact(p, 'From, per night'), month = fact(p, 'From, per month');
  const d = `${p.count} ${p.type.plural.toLowerCase()} in ${p.place.name}, ${p.place.region}${p.length === 'monthly' ? ' for monthly stays' : ''}${p.length !== 'monthly' && night ? `, from ${night} per night` : ''}${month ? `, from ${month} per month` : ''}. See real prices and free nights, then send a stay request.`;
  return meta({ title: heading(p), path: p.path, noindex: !p.indexable, description: d.slice(0, 160) });
}

export async function PlacePage({ type, length, place }: { type: string; length: 'monthly' | null; place: string }) {
  const p = await seoPage(type, length, place).catch(() => null);
  if (!p) notFound();
  const [all, near] = await Promise.all([gatedPages().catch(() => []), nearby(p.place.id)]);
  const about = (km: number) => (km < 1 ? 'under 1 km' : `about ${Math.round(km)} km`);
  const pois = near.filter((n) => n.kind === 'poi').slice(0, 4), hoods = near.filter((n) => n.kind === 'area').slice(0, 4);
  const related = all.filter((g) => g.path !== p.path && (g.path.endsWith(`/${p.place.id}`) || g.path.endsWith(`/${p.place.city_id}`) || g.path.startsWith(`/rentals/${p.type.id}/`))).slice(0, 6);
  const qa = questions(p);
  const h = heading(p);
  return (
    <div className="min-h-screen bg-white pt-24 pb-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Rentals', '/rentals'], [h]], p.path), qa.length >= 3 ? faq(qa) : null]} />
      <div className="container mx-auto px-6 max-w-6xl">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-500 mb-6"><Link href="/" className="hover:text-[#0A0A0A]">Home</Link> / <Link href="/rentals" className="hover:text-[#0A0A0A]">Rentals</Link> / <span className="text-[#0A0A0A]">{h}</span></nav>
        <h1 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-4">{h}</h1>
        <p className="text-lg text-gray-700 mb-8 max-w-3xl">BOOOK has {p.count} {p.type.plural.toLowerCase()} in {p.place.name}{p.place.kind === 'area' ? `, ${p.place.city}` : ''}, {p.place.region}{p.length === 'monthly' ? ' that take monthly stays' : ''}. Every figure on this page comes from these listings and their calendars.</p>
        <h2 className="text-2xl font-bold text-[#0A0A0A] mb-4">At a glance</h2>
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">{p.facts.map(([k, v]) => <div key={k} className="border border-gray-200 p-4"><dt className="text-xs text-gray-500 mb-1">{k}</dt><dd className="font-semibold text-[#0A0A0A]">{v}</dd></div>)}</dl>
        <h2 className="text-2xl font-bold text-[#0A0A0A] mb-4">The places</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          {p.properties.map((l) => (
            <article key={l.slug} className="border border-gray-200 flex flex-col">
              {l.images[0] && <div className="relative aspect-video overflow-hidden"><Image src={l.images[0]} alt={l.title} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" /></div>}
              <div className="p-5 flex flex-col flex-1">
                <h3 className="font-semibold text-[#0A0A0A] mb-1"><Link href={`/book/${l.slug}`} className="hover:text-[#C9A84C]">{l.title}</Link></h3>
                <p className="text-xs text-gray-500 mb-2">{l.location}{l.bedrooms !== null ? `, ${l.bedrooms} bedroom${l.bedrooms === 1 ? '' : 's'}` : ''}, sleeps {l.max_guests}</p>
                <p className="font-bold text-[#0A0A0A] mt-auto">{p.length === 'monthly' && l.monthly_price_cents ? `${dollars(l.monthly_price_cents)} / month` : `${dollars(l.price_cents)} / night`}</p>
              </div>
            </article>
          ))}
        </div>
        {qa.length > 0 && (<><h2 className="text-2xl font-bold text-[#0A0A0A] mb-4">Questions</h2>
          <div className="mb-12 max-w-3xl">{qa.map((x) => <div key={x.question} className="border-b border-gray-200 py-4"><h3 className="font-semibold text-[#0A0A0A] mb-1">{x.question}</h3><p className="text-gray-700">{x.answer}</p></div>)}</div></>)}
        {(pois.length > 0 || hoods.length > 0) && (<><h2 className="text-2xl font-bold text-[#0A0A0A] mb-4">Around {p.place.name}</h2>
          <ul className="grid md:grid-cols-2 gap-2 mb-12 text-gray-700">{[...pois, ...hoods].map((n) => <li key={n.id}>{n.name}: {about(n.km)} from the centre of {p.place.name}</li>)}</ul></>)}
        {related.length > 0 && (<><h2 className="text-2xl font-bold text-[#0A0A0A] mb-4">Nearby and similar</h2><ul className="grid md:grid-cols-2 gap-2 mb-12">{related.map((g) => <li key={g.path}><Link href={g.path} className="underline hover:text-[#C9A84C]">{g.title}</Link></li>)}</ul></>)}
        <p><Link href="/book" className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium">Browse every stay and experience</Link></p>
      </div>
    </div>
  );
}
