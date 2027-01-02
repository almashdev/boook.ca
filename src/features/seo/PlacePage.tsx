import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { breadcrumbs, faq } from '@almash/kit/seo';
import { VizBoard, VizFaq, type VizSection } from '@almash/kit/seo-viz';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { Photo } from '@/features/site/Photo';
import { amenities } from '@/lib/amenities';
import { dollars } from '@/lib/money';
import { LARGE_STAYS } from '@/lib/offer';
import { SITE } from '@/lib/site-seo';
import { KindBar } from '@/features/site/KindBar';
import { gatedPages, nearby, seoPage, type SeoPage } from '@/server/public';

// Place pages: "<type> for rent in <place>" and the monthly version. Generated on demand from one database function
// (app.seo_page). Every sentence is this page's own data; a missing fact drops its sentence. Every page
// with a real property on it is offered to search (almash REQ-134); an unknown type or place is a 404.
const fact = (p: SeoPage, label: string) => { const v = p.facts.find(([k]) => k === label)?.[1]; return v === undefined ? null : value(label, v); };
// the database writes $3800 and amenity codes: here they read as on every other page
const value = (k: string, v: string) => (/amenit/i.test(k) ? amenities(v.split(/,\s*/)).map((a) => a.label).join(', ') : v.replace(/\$(\d{4,})(?=\D|$)/g, (_m, n: string) => `$${Number(n).toLocaleString('en-CA')}`));
/** "1 condo", "3 lofts" */
const counted = (p: SeoPage) => `${p.count} ${(p.count === 1 ? p.type.label : p.type.plural).toLowerCase()}`;
const heading = (p: SeoPage) => (p.length === 'monthly' ? `Monthly ${p.type.label.toLowerCase()} rentals in ${p.place.name}` : `${p.type.plural} for rent in ${p.place.name}`);

function questions(p: SeoPage): Array<{ question: string; answer: string }> {
  const plural = p.type.plural.toLowerCase(), where = p.place.name, q: Array<{ question: string; answer: string }> = [];
  const night = fact(p, 'From, per night'), month = fact(p, 'From, per month'), open30 = fact(p, 'Open for the next 30 days'), sleeps = fact(p, 'Largest place sleeps');
  if (night && p.length !== 'monthly') q.push({ question: `How much do ${plural} in ${where} cost per night?`, answer: `Our ${plural} in ${where} start at ${night} per night${fact(p, 'Typical night') ? `, and a typical night is ${fact(p, 'Typical night')}` : ''}, before taxes and fees.` });
  if (month) q.push({ question: `Can I rent one of the ${plural} in ${where} by the month?`, answer: `Yes. Monthly stays start at ${month} per month${fact(p, 'Typical month') ? `, and a typical month is ${fact(p, 'Typical month')}` : ''}.` });
  if (open30) q.push({ question: `How many ${plural} in ${where} are open in the next 30 days?`, answer: `${open30} of our ${p.count} ${plural} in ${where} have every night available for the next 30 days. Others have some nights available: each listing shows its taken nights.` });
  if (sleeps) q.push({ question: `How many guests can stay?`, answer: `The largest of these ${plural} sleeps ${sleeps} guests. Each listing shows its own limit.` });
  return q;
}

export async function placeMetadata(type: string, length: 'monthly' | null, place: string): Promise<Metadata> {
  const p = await seoPage(type, length, place).catch(() => null);
  if (!p) return { title: 'Rentals | BOOOK', robots: { index: false, follow: true } };
  const night = fact(p, 'From, per night'), month = fact(p, 'From, per month');
  const d = `${counted(p)} in ${p.place.name}, ${p.place.region}${p.length === 'monthly' ? ' for monthly stays' : ''}${p.length !== 'monthly' && night ? `, from ${night} per night` : ''}${month ? `, from ${month} per month` : ''}. See real prices and available nights, then send a stay request.`;
  return meta({ title: heading(p), path: p.path, description: d.slice(0, 160) });
}

export async function PlacePage({ type, length, place }: { type: string; length: 'monthly' | null; place: string }) {
  if (LARGE_STAYS.has(type)) permanentRedirect('/rentals');   // not a small stay (lib/offer.ts, REQ-030)
  const p = await seoPage(type, length, place).catch(() => null);
  if (!p) notFound();
  const [all, near] = await Promise.all([gatedPages().catch(() => []), nearby(p.place.id)]);
  const about = (km: number) => (km < 1 ? 'under 1 km' : `about ${Math.round(km)} km`);
  const pois = near.filter((n) => n.kind === 'poi').slice(0, 4), hoods = near.filter((n) => n.kind === 'area').slice(0, 4);
  const related = all.filter((g) => g.path !== p.path && (g.path.endsWith(`/${p.place.id}`) || g.path.endsWith(`/${p.place.city_id}`) || g.path.startsWith(`/rentals/${p.type.id}/`))).slice(0, 6);
  const qa = questions(p);
  const h = heading(p);
  const keyFacts = new Set(['From, per night', 'Typical night', 'From, per month', 'Typical month', 'Open for the next 30 days', 'Largest place sleeps']);
  const sections: VizSection[] = [
    { id: 'glance', heading: 'Prices and availability', icon: 'chart', paras: [], stats: p.facts.map(([k, v]) => ({ value: value(k, v), label: k, icon: /night|month|From/i.test(k) ? 'dollar' : /sleeps/i.test(k) ? 'users' : /open/i.test(k) ? 'calendar' : 'home', key: keyFacts.has(k) })) },
    ...(pois.length || hoods.length ? [{ id: 'around', heading: `Around ${p.place.name}`, icon: 'pin', paras: [], chart: { caption: `Distance from the centre of ${p.place.name}`, bars: [...pois, ...hoods].map((n) => ({ label: n.name, value: Math.max(n.km, 0.1), text: about(n.km) })) } } satisfies VizSection] : []),
  ];
  const relatedBoard: VizSection[] = related.length ? [{ id: 'related', heading: 'Nearby and similar', icon: 'arrow', paras: [], links: related.map((g) => ({ href: g.path, label: g.title })) }] : [];
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Rentals', '/rentals'], [h]], p.path), qa.length >= 3 ? faq(qa) : null]} />
      <div className="container mx-auto px-6 max-w-6xl seo-body">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-500 mb-6"><Link href="/" className="hover:text-[#0A0A0A]">Home</Link> / <Link href="/rentals" className="hover:text-[#0A0A0A]">Rentals</Link> / <span className="text-[#0A0A0A]">{h}</span></nav>
        <h1 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-4">{h}</h1>
        <p className="text-lg text-gray-700 mb-8 max-w-3xl">BOOOK has {counted(p)} in {p.place.name}{p.place.kind === 'area' ? `, ${p.place.city}` : ''}, {p.place.region}{p.length === 'monthly' ? (p.count === 1 ? ' that takes monthly stays' : ' that take monthly stays') : ''}. Every figure on this page comes from {p.count === 1 ? 'its listing and its calendar' : 'these listings and their calendars'}.</p>
        <KindBar />
        <div className="mb-10"><VizBoard sections={sections} /></div>
        <h2 className="text-2xl font-bold text-[#0A0A0A] mb-4">The places</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          {p.properties.map((l) => (
            <article key={l.slug} className="border border-gray-200 flex flex-col">
              <div className="relative aspect-video overflow-hidden"><Photo src={l.images[0]} alt={l.title} sizes="(max-width: 768px) 100vw, 33vw" /></div>
              <div className="p-5 flex flex-col flex-1">
                <h3 className="font-semibold text-[#0A0A0A] mb-1"><Link href={`/book/${l.slug}`} className="hover:text-[#C9A84C]">{l.title}</Link></h3>
                <p className="text-xs text-gray-500 mb-2">{l.location}{l.bedrooms !== null ? `, ${l.bedrooms} bedroom${l.bedrooms === 1 ? '' : 's'}` : ''}, sleeps {l.max_guests}</p>
                <p className="font-bold text-[#0A0A0A] mt-auto">{p.length === 'monthly' && l.monthly_price_cents ? `${dollars(l.monthly_price_cents)} / month` : `${dollars(l.price_cents)} / night`}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="mb-10"><VizFaq items={qa} /></div>
        <div className="mb-10"><VizBoard sections={relatedBoard} idPrefix="vzr" /></div>
        <p><Link href="/book" className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium">See everything you can book</Link></p>
      </div>
    </div>
  );
}
