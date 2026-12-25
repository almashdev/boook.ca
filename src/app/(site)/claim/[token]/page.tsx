import '@almash/kit/claim/claim.css';
import Link from 'next/link';
import { claimWords } from '@almash/kit/claim';
import { rpc } from '@/lib/db/repo';
import { claimView } from '@/server/claim';
import { claimRemove, removeSitePhotos } from '@/server/actions/supply';
import { OpenLink, Stop } from '@/features/claim/Claim';
import { ClaimFrame } from '@/features/claim/Frame';
import { placeText } from '@/features/supply/words';

export const metadata = { title: 'Your business page | BOOOK', robots: { index: false, follow: false }, referrer: 'same-origin' as const };
export const dynamic = 'force-dynamic';
interface Choices { name: string; slug: string; town: string | null; region: string; claimed: boolean; removed: boolean; photos: boolean; photos_off: boolean }
const W = claimWords('BOOOK'), SIGN_IN = '/account/sign-in?next=/account/listings', dark = 'px-6 py-3 bg-[#0A0A0A] text-white font-medium', plain = 'px-6 py-3 border border-[#0A0A0A] font-medium min-h-11';

// The link in an email to a business. Opening it changes nothing (mail scanners open links too); the buttons do. ?do=photos and ?do=remove put that choice first; ?stop=1 is "I did not ask for this".
export default async function ClaimPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; do?: string; stop?: string }> }) {
  const { token } = await params, { error, do: want, stop } = await searchParams, real = /^[a-f0-9]{64}$/.test(token);
  if (token === 'removed') return <ClaimFrame title="Your page is off the site" lead="We will not write to you again. If you change your mind, you can add your business yourself at any time."><p><Link href="/find" className={plain}>Back to the site</Link></p></ClaimFrame>;
  if (stop && real) return <ClaimFrame title={W.stop} lead="Press the button and we stop writing to you about this business."><Stop token={token} /></ClaimFrame>;
  const [b, v] = real ? await Promise.all([rpc<Choices | null>('supply_claim_view', { p_token: token }), claimView(token)]) : [null, null];
  if (v?.state === 'done') return <ClaimFrame title={W.doneTitle} lead={`${v.business} has its account on BOOOK.`}><p><Link href={SIGN_IN} className={dark}>Sign in to open it</Link></p></ClaimFrame>;
  if (v?.state === 'again') return <ClaimFrame title={v.business}><OpenLink token={token} view={v} /></ClaimFrame>;
  if (!b || b.claimed || b.removed) return (
    <ClaimFrame title={W.endedTitle} lead="If you already manage your page, sign in with your email. If not, open your business page and ask for a new link.">
      {error && <p role="alert" className="border-l-4 border-red-600 bg-[#F5F3F0] p-3 text-sm">{error}</p>}
      <p className="flex flex-wrap gap-4"><Link href={SIGN_IN} className={dark}>Sign in</Link><Link href="/find" className={plain}>Find a business page</Link></p>
    </ClaimFrame>);
  const photos = b.photos_off ? <p role="status" className="border-l-4 border-[#C9A84C] bg-[#F5F3F0] p-3">The photos of your website are off your page, and we do not take them up again. Your page stays.</p> : (
    <form action={removeSitePhotos} className="border-t border-gray-200 pt-5"><input type="hidden" name="token" value={token} /><p className="text-gray-700 mb-3">{b.photos ? 'The photos on your page are loaded from your own website. They go off at once and your page stays.' : 'We show no photos of your website now. Press the button and we never will. Your page stays.'}</p><button className={plain}>Remove my photos</button></form>);
  const remove = <form action={claimRemove} className="border-t border-gray-200 pt-5"><input type="hidden" name="token" value={token} /><p className="text-gray-700 mb-3">Do you not want to be on this site? The page goes off at once and we do not write to you again.</p><button className={plain}>Remove my business</button></form>;
  return (
    <ClaimFrame title={W.openTitle(b.name)} lead={`This is the free page for your business in ${placeText(b.town, b.region)}. Take it over to add photos and prices, block the days that are taken, and answer the people who ask for dates. There is no fee.`}>
      {error && <p role="alert" className="border-l-4 border-red-600 bg-[#F5F3F0] p-3 text-sm">{error}</p>}
      <p><Link href={`/find/b/${b.slug}`} className="underline">See the page as visitors see it</Link></p>
      {want === 'photos' && photos}{want === 'remove' && remove}
      {v?.state === 'open' && <OpenLink token={token} view={v} />}
      {want !== 'photos' && photos}{want !== 'remove' && remove}
    </ClaimFrame>);
}
