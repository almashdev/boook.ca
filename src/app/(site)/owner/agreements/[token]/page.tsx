import Image from 'next/image';
import { notFound } from 'next/navigation';
import { rpc } from '@/lib/db/repo';
import { Box, btnGold, day, field, Note, OwnerPage, STATUS } from '@/features/owner/ui';
import { PrintButton } from '@/features/owner/PrintButton';
import { SignaturePad } from '@/features/site/SignaturePad';
import { agreementSign } from '@/server/actions/owner';
import { requireOwner } from '@/server/owners';

type Agreement = { token: string; title: string; status: string; document: string; sha256: string; fee_pct: number; listing: string | null; signer_name: string | null; signed_at: string | null; reviewed: boolean; drawn_png: string | null };
// Read the whole text, tick, type your full name, draw your signature, sign (REQ-186). The signature is accepted only for the exact text shown.
export default async function AgreementPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; signed?: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();
  const { guest, home } = await requireOwner(`/owner/agreements/${token}`);
  const [sp, a] = await Promise.all([searchParams, rpc<Agreement | null>('owner_agreement', { p_session: guest.session, p_token: token })]);
  if (!a) notFound();
  return (
    <OwnerPage title={a.title} lead={`${a.listing ?? 'All your properties'}. ${STATUS[a.status] ?? a.status}${a.signed_at ? ` on ${day(a.signed_at)} by ${a.signer_name}` : ''}.`} current="/owner/documents" unread={home.unread}>
      <Note sp={sp} />
      {sp.signed && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">Signed. Your copy is kept under Documents and we emailed you a note.</p>}
      <Box>
        <div className="whitespace-pre-wrap text-sm leading-relaxed">{a.document}</div>
        {a.drawn_png && a.signer_name && <figure className="mt-4"><Image src={a.drawn_png} alt={`Signature of ${a.signer_name}`} width={300} height={90} unoptimized className="h-20 w-auto" />
          <figcaption className="text-xs text-gray-600">Signed by {a.signer_name}{a.signed_at ? ` on ${day(a.signed_at)}` : ''}</figcaption></figure>}
        <p className="text-xs text-gray-600 mt-4">Document fingerprint: {a.sha256.slice(0, 16)}</p>
        <div className="mt-3 print:hidden"><PrintButton /></div>
      </Box>
      {a.status === 'sent' && (
        <Box title="Sign">
          <form action={agreementSign} className="grid gap-3">
            <input type="hidden" name="token" value={a.token} /><input type="hidden" name="sha256" value={a.sha256} />
            <label className="flex gap-2 items-start text-sm"><input type="checkbox" name="agree" required className="mt-1" /> I have read this agreement and I agree to it.</label>
            <label className="text-sm font-medium">Your full name<input name="name" defaultValue={home.name ?? ''} required minLength={2} maxLength={120} autoComplete="name" className={field} /></label>
            <SignaturePad />
            <div><button className={btnGold}>Sign the agreement</button></div>
          </form>
        </Box>)}
    </OwnerPage>
  );
}
