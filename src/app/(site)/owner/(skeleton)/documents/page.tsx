import Link from 'next/link';
import { rpc } from '@/lib/db/repo';
import { Box, day, Note, OwnerPage, STATUS } from '@/features/owner/ui';
import { OwnerFilesBox } from '@/features/owner/OwnerFilesBox';
import type { OwnerFiles } from '@/lib/owner-files';
import { requireOwner } from '@/server/owners';

type Doc = { token: string; title: string; status: string; listing: string | null; sent_at: string; signed_at: string | null };
export default async function OwnerDocuments({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { guest, home } = await requireOwner('/owner/documents');
  const [sp, docs, files] = await Promise.all([searchParams, rpc<Doc[]>('owner_documents', { p_session: guest.session }), rpc<OwnerFiles>('owner_files', { p_session: guest.session })]);
  return (
    <OwnerPage title="Documents" lead="Your agreements with BOOOK, and the files we need from you. A signed agreement is kept exactly as you signed it." current="/owner/documents" unread={home.unread}>
      <Note sp={sp} />
      <Box title="Agreements">
        {docs.length === 0 ? <p className="text-gray-600">No documents yet.</p> : (
          <ul className="grid gap-2">{docs.map((d) => <li key={d.token} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-2">
            <span><Link className="underline font-medium" href={`/owner/agreements/${d.token}`}>{d.title}</Link>{d.listing ? `, ${d.listing}` : ''}</span>
            <span className="text-sm">{d.signed_at ? `${STATUS[d.status] ?? d.status} ${day(d.signed_at)}` : `${d.status === 'sent' ? 'Waiting for your signature' : STATUS[d.status] ?? d.status}, sent ${day(d.sent_at)}`}</span></li>)}</ul>)}
      </Box>
      <OwnerFilesBox v={files} />
    </OwnerPage>
  );
}
