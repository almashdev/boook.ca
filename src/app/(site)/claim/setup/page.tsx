import '@almash/kit/claim/claim.css';
import Link from 'next/link';
import { Steps } from '@/features/claim/Claim';
import { ClaimFrame } from '@/features/claim/Frame';
import { claimCookie, claimSteps } from '@/server/claim';

export const metadata = { title: 'Open your business account', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
// The steps after the link: details, then the terms. The cookie of the link opens them; the database knows which is next.
export default async function ClaimSetup() {
  const s = await claimSteps(await claimCookie());
  if (!s) return <ClaimFrame title="These steps are closed"><p className="text-gray-700">Open the link in our email again: what you filled in is saved. If the account is open already, <Link className="underline" href="/account/sign-in?next=/account/listings">sign in</Link>.</p></ClaimFrame>;
  return <ClaimFrame title={s.business} lead={`${s.place ? `${s.place}. ` : ''}Your free business account on BOOOK.`}><Steps state={s} /></ClaimFrame>;
}
