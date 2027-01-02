import { torontoToday } from '@/lib/toronto-day';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LookWatch } from '@almash/kit/leads/capture';
import { breadcrumbs, product } from '@almash/kit/seo';
import { RequestForm } from '@/features/site/RequestForm';
import { LineButtons } from '@/features/site/SiteContext';
import { AmenityList } from '@/features/site/AmenityList';
import { Gallery } from '@/features/site/Gallery';
import { Heart } from '@/features/site/Heart';
import { PlaceCard } from '@/features/site/PlaceCard';
import { BookSteps, HostBox } from '@/features/site/PageParts';
import { firstSteps, ownHost } from '@/features/site/booking-steps';
import { ShareLink } from '@/features/site/ShareLink';
import { cancelWords } from '@/features/site/chat-answers';
import { ShareButton } from '@/features/app-shell/ShareButton';
import { JsonLd } from '@/features/seo/JsonLd';
import { meta } from '@/features/seo/meta';
import { readTrip, similarTo, toCard } from '@/lib/cards';
import { clock12 } from '@/lib/dates';
import { dollars, unitLabel } from '@/lib/money';
import { SITE } from '@/lib/site-seo';
import { catalogue, gatedPages, listingPage, listingReviews, settings } from '@/server/public';
import { SERVICES, qrAddress } from '@/lib/cross-sell';
import { qrSvg } from '@/lib/qr';
import { origin } from '@/server/env';
import { KindBar } from '@/features/site/KindBar';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const SOURCE: Record<string, string> = { google: 'Google', airbnb: 'Airbnb', vrbo: 'VRBO' };
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}.`);

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const l = await listingPage((await params).slug).catch(() => null);
  if (!l) return { title: 'Listing | BOOOK', robots: { index: false, follow: true } };
  const where = l.city ?? l.market;
  const base = `${l.title}, ${where}. From ${dollars(l.price_cents)} per ${unitLabel(l.price_unit)}, up to ${l.max_guests} guests. ${l.description}`;
  return meta({ title: clip(`${l.title} in ${where}`, 52), path: `/book/${l.slug}`, noindex: l.is_sample, share: l.title,
    description: clip(base.length < 70 ? `${base} Send a stay request and we reply by email.` : base, 158) });
}

// One page per listing. The exact address is never here: the database function that feeds this page does not return it.
export default async function ListingPage({ params, searchParams }: Props) {
  const l = await listingPage((await params).slug).catch(() => null);
  if (!l) notFound();
  const q = await searchParams, want = readTrip({ get: (k) => { const v = q[k]; return (Array.isArray(v) ? v[0] : v) ?? null; } });
  const today = torontoToday(), dated = want.from >= today;
  const [s, all, gated, rv] = await Promise.all([settings(), catalogue().catch(() => []), l.is_sample || !l.property_type ? [] : gatedPages().catch(() => []), l.is_sample ? null : listingReviews(l.slug).catch(() => null)]);
  const rated = rv && rv.count > 0 && rv.average ? { average: Number(rv.average), count: rv.count } : undefined;
  const placeLinks = gated.filter((g) => [l.city_id, l.area_id].some((p) => p && g.path === `/rentals/${l.property_type}/${p}`));
  const similar = similarTo({ ...l, ...toCard(l) }, all);
  const stay = l.category === 'property', cancel = cancelWords(s.cancellation_tiers).trim();
  const facts: Array<[string, string]> = [
    ...(l.property_type_label ? [['Type', l.property_type_label] as [string, string]] : []),
    ...(l.bedrooms !== null ? [['Bedrooms', String(l.bedrooms)] as [string, string]] : []),
    ...(l.beds !== null ? [['Beds', String(l.beds)] as [string, string]] : []),
    ...(l.baths !== null ? [['Bathrooms', String(l.baths)] as [string, string]] : []),
    ['Guests', `Up to ${l.max_guests}`],
    ...(l.category === 'property' && l.check_in_time ? [['Check-in', `From ${clock12(l.check_in_time)}`] as [string, string]] : []),
    ...(l.category === 'property' && l.check_out_time ? [['Check-out', `By ${clock12(l.check_out_time)}`] as [string, string]] : []),
    ...(stay && (l.min_nights ?? 1) > 1 ? [['Shortest stay', `${l.min_nights} nights`] as [string, string]] : []),
    ...(l.monthly_price_cents ? [['Monthly', `${dollars(l.monthly_price_cents)} per month`] as [string, string]] : [])
  ];
  return (
    <div className="min-h-dvh bg-white pt-24 pb-16">
      {!l.is_sample && <LookWatch about={`/book/${l.slug}`} />}
      <JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Book', '/book'], [l.title]], `/book/${l.slug}`),
        l.is_sample ? null : product(SITE, { name: l.title, path: `/book/${l.slug}`, description: l.description, images: l.images, priceCents: l.price_cents, currency: 'CAD', inStock: l.available, rating: rated })]} />
      <div className="container mx-auto px-6">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-600 mb-6"><Link href="/" className="hover:text-[#0A0A0A]">Home</Link> / <Link href="/book" className="hover:text-[#0A0A0A]">Book</Link> / <span className="text-[#0A0A0A]">{l.title}</span></nav>
        {l.is_sample && <p className="mb-6 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-4 text-sm"><strong>Sample listing.</strong> This shows the kind of listing we arrange, with a stock photo. Request it and we match you with a real one like it.</p>}
        <div className="grid lg:grid-cols-[1.4fr_1fr] gap-10">
          <div className="min-w-0">
            <Gallery images={l.images} alt={l.is_sample ? `${l.title}, sample photo` : l.title} />
            <h1 className="text-3xl md:text-4xl font-bold text-[#0A0A0A] mb-2">{l.title}</h1>
            <p className="text-gray-600 mb-4">{l.location}</p>
            <div className="flex flex-wrap gap-3 mb-6"><Heart slug={l.slug} title={l.title} words /><ShareLink title={l.title} path={`/book/${l.slug}`} /><ShareButton title={l.title} path={`/book/${l.slug}`} /></div>
            <p className="text-lg text-gray-700 leading-relaxed mb-8">{l.description}</p>
            {l.search_copy && <p className="text-gray-700 leading-relaxed mb-8">{l.search_copy}</p>}
            <h2 className="text-xl font-bold text-[#0A0A0A] mb-3">The details</h2>
            <dl className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">{facts.map(([k, v]) => <div key={k} className="border border-gray-200 p-4"><dt className="text-xs text-gray-600 mb-1">{k}</dt><dd className="font-semibold text-[#0A0A0A]">{v}</dd></div>)}</dl>
            {l.amenities.length > 0 && (<><h2 className="text-xl font-bold text-[#0A0A0A] mb-3">What is included</h2><AmenityList codes={l.amenities} /></>)}
            {(stay || l.house_rules) && (<><h2 className="text-xl font-bold text-[#0A0A0A] mb-3">Good to know</h2>
              <dl className="mb-8 grid gap-4 text-gray-700">
                {stay && !l.is_sample && <div><dt className="font-semibold text-[#0A0A0A]">What you pay</dt><dd>The nights{l.cleaning_fee_cents ? `, one cleaning fee of ${dollars(l.cleaning_fee_cents)}` : ''} and the taxes. Pick your dates and the full price shows before you send anything.</dd></div>}
                {l.house_rules && <div><dt className="font-semibold text-[#0A0A0A]">House rules</dt><dd className="whitespace-pre-line">{l.house_rules}</dd></div>}
                {stay && cancel && <div><dt className="font-semibold text-[#0A0A0A]">If you cancel</dt><dd>{cancel} <Link href="/cancellation-policy" className="underline">How cancelling works</Link></dd></div>}
                {stay && <div><dt className="font-semibold text-[#0A0A0A]">Before check-in</dt><dd>We hold a refundable damage deposit on your card and check the photo ID of the guest who booked.</dd></div>}
              </dl></>)}
            {rv && rv.count > 0 && (<section aria-labelledby="reviews-h" className="mb-8"><h2 id="reviews-h" className="text-xl font-bold text-[#0A0A0A] mb-1">Guest reviews</h2>
              <p className="text-gray-700 mb-4">{Number(rv.average).toFixed(1)} of 5 from {rv.count} review{rv.count === 1 ? '' : 's'}.</p>
              <ul className="space-y-4">{rv.items.map((r) => <li key={r.at} className="border border-gray-200 p-4">
                <p className="font-semibold text-[#0A0A0A]">{r.rating} of 5 <span className="font-normal text-gray-600">by {r.author}{r.stayed_on ? `, stayed ${new Date(`${r.stayed_on}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' })}` : ''}{r.source !== 'boook' ? `, from ${SOURCE[r.source] ?? 'another site'}` : ''}</span></p>
                {r.body && <p className="text-gray-700 mt-1 whitespace-pre-line">{r.body}</p>}
                {r.reply && <p className="text-sm text-gray-600 mt-2 border-l-2 border-[#C9A84C] pl-3">Reply from BOOOK: {r.reply}</p>}</li>)}</ul></section>)}
            <HostBox rows={ownHost(l, s.reply_promise)} />
            <BookSteps steps={firstSteps()}><p className="text-sm mt-3"><Link href="/how-it-works" className="underline">See every step, to check-out</Link></p></BookSteps>
            {placeLinks.length > 0 && (<><h2 className="text-xl font-bold text-[#0A0A0A] mb-3">More like this</h2><ul className="space-y-1 mb-8">{placeLinks.map((g) => <li key={g.path}><Link href={g.path} className="underline hover:text-[#C9A84C]">{g.title}</Link></li>)}</ul></>)}
          </div>
          <aside className="lg:sticky lg:top-24 self-start border border-gray-200">
            <div className="p-6 border-b border-gray-100">
              <p className="text-2xl font-bold text-[#0A0A0A]">{dollars(l.price_cents)} <span className="text-base font-normal text-gray-600">/ {unitLabel(l.price_unit)}</span></p>
              <p className="text-sm text-gray-600">{l.is_sample ? 'Typical price for one like this' : 'Send a request. Nothing is charged at this step.'}</p>
            </div>
            <RequestForm listing={{ slug: l.slug, title: l.title, price_cents: l.price_cents, price_unit: l.price_unit, max_guests: l.max_guests, is_sample: l.is_sample, taken: l.taken, min_nights: l.min_nights }} dateFrom={dated ? want.from : ''} dateTo={dated ? want.to : ''} guests={Math.min(want.guests, l.max_guests)} />
            <LineButtons className="px-4 sm:px-6 pb-6 *:grow *:text-center" label={false} />
            {l.category === 'property' && !l.is_sample && (
              <section aria-labelledby="qr-h" className="mt-6 border-t border-gray-100 p-6" data-testid="listing-qr">
                <h2 id="qr-h" className="text-base font-bold text-[#0A0A0A] mb-2">Add more to your stay</h2>
                <p className="text-sm text-gray-700 mb-3">Scan for {SERVICES.map((x) => x.title.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>
                <a href={`/q/${l.slug}`} aria-label="Open the page for cars, boats, jet skis and chauffeurs" dangerouslySetInnerHTML={{ __html: qrSvg(qrAddress(origin(), l.slug), { label: `Scan to add a car, a boat, a jet ski or a chauffeur to your stay at ${l.title}`, size: 160 }) }} className="inline-block border border-gray-200 p-1" />
              </section>
            )}
          </aside>
        </div>
        {similar.length > 0 && <section aria-labelledby="similar-h" className="mt-12"><h2 id="similar-h" className="text-2xl font-bold text-[#0A0A0A] mb-4">You may also like</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{similar.map((x) => <PlaceCard key={x.slug} l={toCard(x)} level="h3" />)}</div></section>}
        <KindBar className="mt-12" />
      </div>
    </div>
  );
}
