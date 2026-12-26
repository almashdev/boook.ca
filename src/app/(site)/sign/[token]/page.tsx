import { headers } from 'next/headers';
import Link from 'next/link';
import '@almash/kit/sign-docs/sign-docs.css';
import { CONSENT_TEXT } from '@almash/kit/esign';
import { signDay } from '@almash/kit/sign-docs';
import { SignDocument } from '@almash/kit/sign-docs/SignForm';
import { ClaimFrame } from '@/features/claim/Frame';
import { SIGN_WORDS } from '@/features/documents-to-sign/words';
import { signDocs } from '@/server/sign-docs';

// A document to sign, by its private link (REQ-112): read it, fill in the marked places, sign. No account is needed.
export const metadata = { title: 'Sign a document | BOOOK', robots: { index: false, follow: false }, referrer: 'no-referrer' as const };
export const dynamic = 'force-dynamic';
const Help = () => <p>Reply to the email it came with, or write to us from the <Link href="/contact" className="underline">contact page</Link>, and we send you a new link.</p>;
export default async function Sign({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, d = await signDocs.open(token, await headers());
  if (d === 'limited') return <ClaimFrame title="Wait a little" lead="This page was opened too many times in the last hour. Try again later." />;
  if (!d) return <ClaimFrame title="This link does not work" lead="It is not complete, or the document was withdrawn."><Help /></ClaimFrame>;
  if (d.status === 'expired') return <ClaimFrame title="This link has ended" lead="The time to sign is over."><Help /></ClaimFrame>;
  return (
    <ClaimFrame wide title={d.title} lead={`${d.number}, for ${d.name}.${d.status === 'open' ? ` Read it, fill in the marked places and sign by ${signDay(d.until, SIGN_WORDS.timeZone)}.` : ''}`}>
      <SignDocument token={token} doc={d} timeZone={SIGN_WORDS.timeZone} consent={CONSENT_TEXT} />
    </ClaimFrame>
  );
}
