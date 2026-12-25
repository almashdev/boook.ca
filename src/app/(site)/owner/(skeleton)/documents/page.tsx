import Link from 'next/link';
import { rpc } from '@/lib/db/repo';
import { Box, day, OwnerPage, STATUS } from '@/features/owner/ui';
import { requireOwner } from '@/server/owners';

type Doc = { token: string; title: string; status: string; listing: string | null; sent_at: string; signed_at: string | null };
export default async function OwnerDocuments() {
  const { guest, home } = await requireOwner('/owner/documents');
  const docs = await rpc<Doc[]>('owner_documents', { p_session: guest.session });
  return (
    <OwnerPage title="Documents" lead="Your agreements with BOOOK. A signed agreement is kept exactly as you signed it." current="/owner/documents" unread={home.unread}>
      <Box>
        {docs.length === 0 ? <p className="text-gray-600">No documents yet.</p> : (
          <ul className="grid gap-2">{docs.map((d) => <li key={d.token} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-2">
            <span><Link className="underline font-medium" href={`/owner/agreements/${d.token}`}>{d.title}</Link>{d.listing ? `, ${d.listing}` : ''}</span>
            <span className="text-sm">{d.signed_at ? `${STATUS[d.status] ?? d.status} ${day(d.signed_at)}` : `${d.status === 'sent' ? 'Waiting for your signature' : STATUS[d.status] ?? d.status}, sent ${day(d.sent_at)}`}</span></li>)}</ul>)}
      </Box>
    </OwnerPage>
  );
}
