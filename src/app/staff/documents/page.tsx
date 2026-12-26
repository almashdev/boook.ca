import Link from 'next/link';
import '@almash/kit/sign-docs/sign-docs.css';
import type { DocRow } from '@almash/kit/sign-docs';
import { SignDocsList } from '@almash/kit/sign-docs/SignDocsList';
import { SignDocUpload } from '@almash/kit/sign-docs/Staff';
import { SIGN_WORDS } from '@/features/documents-to-sign/words';
import { btn2, Card, Empty, Head, input } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';

// Documents to sign (REQ-112): upload any PDF, check the places the tool found, send it, and follow it until it is signed.
export default async function Documents({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await requireStaff('/staff/documents');
  const q = ((await searchParams).q ?? '').slice(0, 60), rows = await door<DocRow[]>(staff, 'staff_read', 'sign_docs', { q });
  return (<>
    <Head title="Documents to sign" lead="Send any PDF to be signed: a form, a waiver, an agreement with a partner. The agreement of a stay is signed with its offer, and an owner's management agreement on the owner's page, not here." />
    <Card title="New document"><SignDocUpload words={SIGN_WORDS} /></Card>
    <form method="get" action="/staff/documents" className="mb-4 flex flex-wrap items-end gap-2"><label className="text-sm">Search<input type="search" name="q" defaultValue={q} maxLength={60} placeholder="Title, number, name or email" className={input} /></label>
      <button className={btn2}>Show</button>{q && <Link href="/staff/documents" className="underline py-2">Clear</Link>}</form>
    {q && !rows.length ? <Empty>No document fits that search.</Empty> : <SignDocsList rows={rows} words={SIGN_WORDS} />}
  </>);
}
