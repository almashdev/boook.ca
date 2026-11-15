import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, Card, Empty, Head, when } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';

type Row = { id: string; status: string; name: string; email: string | null; page: string | null; number: string | null; last_at: string; assignee: string | null; last: string | null; unread: boolean };
// Chats from the site and messages from guests about their stays. Waiting ones first; the page updates by itself.
export default async function Inbox() {
  const staff = await requireStaff('/staff/inbox');
  if (!['admin', 'guest_support', 'sales', 'operations'].includes(staff.role)) redirect('/staff');
  const rows = await door<Row[]>(staff, 'staff_read', 'inbox', {});
  return (<>
    <Head title="Inbox" lead="The site chat and guests' messages about their stays. Answer waiting ones first: visitors watch the chat box for a few minutes." />
    <Card>{rows.length === 0 ? <Empty>No conversations right now.</Empty> : <ul className="divide-y divide-[var(--line)]">{rows.map((r) => (
      <li key={r.id} className="py-3 text-sm"><Link href={`/staff/inbox/${r.id}`} className="font-semibold underline">{r.name}{r.number ? `, stay ${r.number}` : ' (site chat)'}</Link>{' '}
        {r.status === 'waiting' ? <Badge tone="gold">waiting{r.unread ? ', new' : ''}</Badge> : <Badge tone={r.status === 'closed' ? 'plain' : 'dark'}>{r.status}</Badge>}
        <span className="block text-[var(--text-2)]">{r.last}</span><span className="block text-xs text-[var(--text-2)]">{when(r.last_at)}{r.assignee ? `, ${r.assignee}` : ''}{r.page ? `, from ${r.page}` : ''}</span></li>))}</ul>}</Card>
  </>);
}
