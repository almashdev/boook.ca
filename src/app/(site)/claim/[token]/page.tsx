import Link from 'next/link';
import { rpc } from '@/lib/db/repo';
import { claimPage, claimRemove, removeSitePhotos } from '@/server/actions/supply';
import { placeText } from '@/features/supply/words';

export const metadata = { title: 'Your business page | BOOOK', robots: { index: false, follow: false }, referrer: 'same-origin' as const };
export const dynamic = 'force-dynamic';

// The link in an email to a business. Opening it changes nothing (mail scanners open links too); the three buttons do. ?do=photos ("Remove my photos" in an email) puts that choice first.
export default async function ClaimPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; do?: string }> }) {
  const { token } = await params, { error, do: want } = await searchParams;
  const b = /^[a-f0-9]{64}$/.test(token) ? await rpc<{ name: string; slug: string; town: string | null; region: string; claimed: boolean; removed: boolean; photos: boolean; photos_off: boolean } | null>('supply_claim_view', { p_token: token }) : null;
  const done = token === 'removed';
  const photos = !b ? null : b.photos_off ? <p role="status" className="border-l-4 border-[#C9A84C] bg-[#F5F3F0] p-3">The photos of your website are off your page, and we do not take them up again. Your page stays.</p> : (
    <form action={removeSitePhotos} className="border-t border-gray-200 pt-5"><input type="hidden" name="token" value={token} /><p className="text-gray-700 mb-3">{b.photos ? 'The photos on your page are loaded from your own website. They go off at once and your page stays.' : 'We show no photos of your website now. Press the button and we never will. Your page stays.'}</p><button className="px-6 py-3 border border-[#0A0A0A] font-medium min-h-11">Remove my photos</button></form>);
  return (
    <div className="min-h-dvh bg-white pt-28 pb-16"><div className="container mx-auto px-6 max-w-xl grid gap-5">
      {error && <p role="alert" className="border-l-4 border-red-600 bg-[#F5F3F0] p-3 text-sm">{error}</p>}
      {b && !b.claimed && !b.removed ? (<>
        <h1 className="text-3xl font-bold text-[#0A0A0A]">{b.name}</h1>
        <p className="text-lg text-gray-700">This is the free page for your business in {placeText(b.town, b.region)}. Take it over to add photos and prices, block the days that are taken, and answer the people who ask for dates. There is no fee.</p>
        <p><Link href={`/find/b/${b.slug}`} className="underline">See the page as visitors see it</Link></p>
        {want === 'photos' && photos}
        <form action={claimPage}><input type="hidden" name="token" value={token} /><button className="w-full sm:w-auto px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11">This is my business: open my account</button></form>
        {want !== 'photos' && photos}
        <form action={claimRemove} className="border-t border-gray-200 pt-5"><input type="hidden" name="token" value={token} /><p className="text-gray-700 mb-3">Do you not want to be on this site? The page goes off at once and we do not write to you again.</p><button className="px-6 py-3 border border-[#0A0A0A] font-medium min-h-11">Remove my business</button></form>
      </>) : (<>
        <h1 className="text-3xl font-bold text-[#0A0A0A]">{done ? 'Your page is off the site' : 'This link has ended'}</h1>
        <p className="text-lg text-gray-700">{done ? 'We will not write to you again. If you change your mind, you can add your business yourself at any time.' : 'If you already manage your page, sign in with your email. If not, open your business page and ask for a new link.'}</p>
        <p className="flex flex-wrap gap-4"><Link href="/account/sign-in?next=/account/listings" className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">Sign in</Link><Link href="/find" className="px-6 py-3 border border-[#0A0A0A] font-medium">Find a business page</Link></p>
      </>)}
    </div></div>
  );
}
