import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { breadcrumbs, product } from '@almash/kit/seo';
import { RequestForm } from '@/features/site/RequestForm';
import { LineButtons } from '@/features/site/SiteContext';
import { ShareButton } from '@/features/app-shell/ShareButton';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { dollars, unitLabel } from '@/lib/money';
import { SITE } from '@/lib/site-seo';
import { gatedPages, listingPage, listingReviews } from '@/server/public';
import { SERVICES, qrAddress } from '@/lib/cross-sell';
import { qrSvg } from '@/lib/qr';
import { origin } from '@/server/env';

type Props = { params: Promise<{ slug: string }> };
const SOURCE: Record<string, string> = { google: 'Google', airbnb: 'Airbnb', vrbo: 'VRBO' };
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}.`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await listingPage((await params).slug).catch(() => null);
  if (!l) return { title: 'Listing | BOOOK', robots: { index: false, follow: true } };
  const where = l.city ?? l.market;
  const base = `${l.title}, ${where}. From ${dollars(l.price_cents)} per ${unitLabel(l.price_unit)}, up to ${l.max_guests} guests. ${l.description}`;
  return meta({ title: clip(`${l.title} in ${where}`, 52), path: `/book/${l.slug}`, noindex: l.is_sample, share: l.title,
    description: clip(base.length < 70 ? `${base} Send a stay request and we reply by email.` : base, 158) });
}

// One page per listing. The exact address is never here: the database function that feeds this page does not return it.
export default async function ListingPage({ params }: Props) {
  const l = await listingPage((await params).slug).catch(() => null);
  if (!l) notFound();
  const [gated, rv] = await Promise.all([l.is_sample || !l.property_type ? [] : gatedPages().catch(() => []), l.is_sample ? null : listingReviews(l.slug).catch(() => null)]);
  const rated = rv && rv.count > 0 && rv.average ? { average: Number(rv.average), count: rv.count } : undefined;
  const placeLinks = gated.filter((g) => [l.city_id, l.area_id].some((p) => p && g.path === `/rentals/${l.property_type}/${p}`));
  const facts: Array<[string, string]> = [
    ...(l.property_type_label ? [['Type', l.property_type_label] as [string, string]] : []),
    ...(l.bedrooms !== null ? [['Bedrooms', String(l.bedrooms)] as [string, string]] : []),
    ...(l.beds !== null ? [['Beds', String(l.beds)] as [string, string]] : []),
    ...(l.baths !== null ? [['Bathrooms', String(l.baths)] as [string, string]] : []),
    ['Guests', `Up to ${l.max_guests}`],
    ...(l.category === 'property' && l.check_in_time ? [['Check-in', `From ${l.check_in_time}`] as [string, string]] : []),
    ...(l.category === 'property' && l.check_out_time ? [['Check-out', `By ${l.check_out_time}`] as [string, string]] : []),
    ...(l.monthly_price_cents ? [['Monthly', `${dollars(l.monthly_price_cents)} per month`] as [string, string]] : [])
  ];
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Book', '/book'], [l.title]], `/book/${l.slug}`),
        l.is_sample ? null : product(SITE, { name: l.title, path: `/book/${l.slug}`, description: l.description, images: l.images, priceCents: l.price_cents, currency: 'CAD', inStock: l.available, rating: rated })]} />
      <div className="container mx-auto px-6">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-500 mb-6"><Link href="/" className="hover:text-[#0A0A0A]">Home</Link> / <Link href="/book" className="hover:text-[#0A0A0A]">Book</Link> / <span className="text-[#0A0A0A]">{l.title}</span></nav>
        {l.is_sample && <p className="mb-6 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-4 text-sm"><strong>Sample listing.</strong> This shows the kind of place we arrange, with a stock photo. Ask about it and we match you with a real place like it.</p>}
        <div className="grid lg:grid-cols-[1.4fr_1fr] gap-10">
          <div>
            {l.images[0] && <div className="relative aspect-video overflow-hidden mb-6"><Image src={l.images[0]} alt={l.is_sample ? `${l.title}, sample photo` : l.title} fill priority sizes="(max-width: 1024px) 100vw, 60vw" className="object-cover" /></div>}
            {l.images.length > 1 && <div className="grid grid-cols-3 gap-3 mb-6">{l.images.slice(1, 7).map((src, i) => <div key={src} className="relative aspect-video overflow-hidden"><Image src={src} alt={`${l.title}, photo ${i + 2}`} fill sizes="33vw" className="object-cover" /></div>)}</div>}
            <h1 className="text-3xl md:text-4xl font-bold text-[#0A0A0A] mb-2">{l.title}</h1>
            <p className="text-gray-500 mb-6">{l.location}</p>
            <p className="text-lg text-gray-700 leading-relaxed mb-8">{l.description}</p>
            {l.search_copy && <p className="text-gray-700 leading-relaxed mb-8">{l.search_copy}</p>}
            <h2 className="text-xl font-bold text-[#0A0A0A] mb-3">The details</h2>
            <dl className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">{facts.map(([k, v]) => <div key={k} className="border border-gray-200 p-4"><dt className="text-xs text-gray-500 mb-1">{k}</dt><dd className="font-semibold text-[#0A0A0A]">{v}</dd></div>)}</dl>
            {l.amenities.length > 0 && (<><h2 className="text-xl font-bold text-[#0A0A0A] mb-3">Amenities</h2><ul className="flex flex-wrap gap-2 mb-8">{l.amenities.map((a) => <li key={a} className="border border-gray-200 px-3 py-1.5 text-sm">{a}</li>)}</ul></>)}
            {l.house_rules && (<><h2 className="text-xl font-bold text-[#0A0A0A] mb-3">House rules</h2><p className="text-gray-700 whitespace-pre-line mb-8">{l.house_rules}</p></>)}
            {(l.taken?.length ?? 0) > 0 && (<><h2 className="text-xl font-bold text-[#0A0A0A] mb-3">Nights already taken</h2>
              <ul className="text-sm text-gray-700 mb-8 space-y-1">{l.taken!.slice(0, 12).map(([a, b]) => <li key={a + b}>{a} to {b} (the check-out day is free)</li>)}</ul></>)}
            {rv && rv.count > 0 && (<section aria-labelledby="reviews-h" className="mb-8"><h2 id="reviews-h" className="text-xl font-bold text-[#0A0A0A] mb-1">Guest reviews</h2>
              <p className="text-gray-700 mb-4">{Number(rv.average).toFixed(1)} of 5 from {rv.count} review{rv.count === 1 ? '' : 's'}.</p>
              <ul className="space-y-4">{rv.items.map((r) => <li key={r.at} className="border border-gray-200 p-4">
                <p className="font-semibold text-[#0A0A0A]">{r.rating} of 5 <span className="font-normal text-gray-500">by {r.author}{r.stayed_on ? `, stayed ${new Date(`${r.stayed_on}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' })}` : ''}{r.source !== 'boook' ? `, from ${SOURCE[r.source] ?? 'another site'}` : ''}</span></p>
                {r.body && <p className="text-gray-700 mt-1 whitespace-pre-line">{r.body}</p>}
                {r.reply && <p className="text-sm text-gray-600 mt-2 border-l-2 border-[#C9A84C] pl-3">Reply from BOOOK: {r.reply}</p>}</li>)}</ul></section>)}
            {placeLinks.length > 0 && (<><h2 className="text-xl font-bold text-[#0A0A0A] mb-3">More like this</h2><ul className="space-y-1 mb-8">{placeLinks.map((g) => <li key={g.path}><Link href={g.path} className="underline hover:text-[#C9A84C]">{g.title}</Link></li>)}</ul></>)}
          </div>
          <aside className="lg:sticky lg:top-24 self-start border border-gray-200">
            <div className="p-6 border-b border-gray-100">
              <p className="text-2xl font-bold text-[#0A0A0A]">{dollars(l.price_cents)} <span className="text-base font-normal text-gray-500">/ {unitLabel(l.price_unit)}</span></p>
              <p className="text-sm text-gray-500">{l.is_sample ? 'Typical price for a place like this' : 'Send a request. Nothing is charged at this step.'}</p>
            </div>
            <RequestForm listing={{ slug: l.slug, title: l.title, price_cents: l.price_cents, price_unit: l.price_unit, max_guests: l.max_guests, is_sample: l.is_sample, taken: l.taken }} />
            <LineButtons className="mt-4" label={false} />
            <p className="mt-4"><ShareButton title={l.title} path={`/book/${l.slug}`} /></p>
            {l.category === 'property' && !l.is_sample && (
              <section aria-labelledby="qr-h" className="mt-6 border-t border-gray-100 p-6" data-testid="listing-qr">
                <h2 id="qr-h" className="text-base font-bold text-[#0A0A0A] mb-2">Add more to your stay</h2>
                <p className="text-sm text-gray-700 mb-3">Scan for {SERVICES.map((x) => x.title.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>
                <a href={`/q/${l.slug}`} aria-label="Open the page for cars, boats, tickets and chauffeur" dangerouslySetInnerHTML={{ __html: qrSvg(qrAddress(origin(), l.slug), { label: `Scan to add a car, a boat, tickets or a chauffeur to your stay at ${l.title}`, size: 160 }) }} className="inline-block border border-gray-200 p-1" />
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
