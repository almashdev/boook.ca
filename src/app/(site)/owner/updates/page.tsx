import Link from 'next/link';
import { rpc } from '@/lib/db/repo';
import { Box, btnLine, day, OwnerPage } from '@/features/owner/ui';
import { noticesRead } from '@/server/actions/owner';
import { requireOwner } from '@/server/owners';

type Notice = { id: number; title: string; body: string; url: string | null; urgent: boolean; at: string; read: boolean };
// Every notice we send is kept here as well as emailed. Urgent ones are also texted to the phone in your profile.
export default async function OwnerUpdates() {
  const { guest, home } = await requireOwner('/owner/updates');
  const rows = await rpc<Notice[]>('owner_notices', { p_session: guest.session });
  return (
    <OwnerPage title="Updates" lead="Everything we told you, newest first. We email every update; the urgent ones also come by text." current="/owner/updates" unread={home.unread}>
      {home.unread > 0 && <form action={noticesRead} className="mb-4"><button className={btnLine}>Mark all as read</button></form>}
      <Box>
        {rows.length === 0 ? <p className="text-gray-600">No updates yet.</p> : (
          <ul className="grid gap-3">{rows.map((n) => <li key={n.id} className={`border-l-4 pl-3 ${n.read ? 'border-gray-200' : 'border-[#C9A84C]'}`}>
            <p className="font-semibold">{n.url ? <Link className="underline" href={n.url}>{n.title}</Link> : n.title}{n.urgent ? ' (urgent)' : ''}</p>
            <p className="text-sm text-gray-700">{n.body}</p><p className="text-xs text-gray-500">{day(n.at)}</p></li>)}</ul>)}
      </Box>
    </OwnerPage>
  );
}
