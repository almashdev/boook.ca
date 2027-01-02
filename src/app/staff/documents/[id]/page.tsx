import Link from 'next/link';
import { notFound } from 'next/navigation';
import '@almash/kit/sign-docs/sign-docs.css';
import type { DocView } from '@almash/kit/sign-docs';
import { SignDoc } from '@almash/kit/sign-docs/Staff';
import { SIGN_WORDS } from '@/features/documents-to-sign/words';
import { btn2, Head } from '@/features/portal/ui';
import { DbRefusal } from '@/lib/db/repo';
import { door, requireStaff } from '@/server/session';

export default async function Document({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireStaff(`/staff/documents/${id}`);
  const d = await door<DocView>(staff, 'staff_read', 'sign_doc', { id }).catch((e: unknown) => { if (e instanceof DbRefusal && e.code === 'P0001') return null; throw e; });
  if (!d) notFound();
  return (<>
    <p className="mb-2 text-sm"><Link className={btn2} href="/staff/documents">Documents to sign</Link></p>
    <Head title={d.title} lead={`${d.number}${d.by ? `, made by ${d.by}` : ''}`} />
    <SignDoc doc={d} words={SIGN_WORDS} />
  </>);
}
