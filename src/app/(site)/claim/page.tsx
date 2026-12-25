import '@almash/kit/claim/claim.css';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { claimWords } from '@almash/kit/claim';
import { Start } from '@/features/claim/Claim';
import { ClaimFrame } from '@/features/claim/Frame';
import { placeText } from '@/features/supply/words';
import { businessPage } from '@/server/supply';

export const metadata = { title: 'Claim your business', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
// "Claim this business" (platform REQ-112): the address decides (0182), and everybody gets the same answer.
export default async function ClaimStartPage({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const b = await businessPage(String((await searchParams).b ?? '')), w = claimWords('BOOOK');
  if (!b) notFound();
  if (b.claimed) return <ClaimFrame title={`${b.name} is on BOOOK`} lead="This page has an owner."><p>Is it yours? <Link className="underline" href="/account/sign-in?next=/account/listings">Sign in</Link>, or <Link className="underline" href="/contact">write to us</Link> if you think this is wrong.</p></ClaimFrame>;
  return (
    <ClaimFrame title={w.startTitle(b.name)} lead={w.startLead}>
      <p className="text-sm text-gray-600">{placeText(b.town, b.region)}. <Link className="underline" href={`/find/b/${b.slug}`}>See the page</Link></p>
      <Start slug={b.slug} />
    </ClaimFrame>);
}
