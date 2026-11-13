import Link from 'next/link';
import { Badge, btn2, Empty, Flash, Head, Table, when } from '@/features/portal/ui';
import { alertsRead } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type A = { id: string; code: string; tier: string; title: string; body: string | null; url: string; created_at: string; read_at: string | null };
export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/alerts');
  const rows = await door<A[]>(staff, 'staff_read', 'alerts');
  return (<>
    <Head title="Alerts" lead="Yours, newest first."><form action={alertsRead}><input type="hidden" name="back" value="/staff/alerts" /><button className={btn2}>Mark all read</button></form></Head>
    <Flash sp={await searchParams} />
    {rows.length === 0 ? <Empty>No alerts yet.</Empty> : (
      <Table head={['Alert', 'About', 'Raised', 'State']}>{rows.map((a) => (
        <tr key={a.id} className="border-b border-gray-100"><td className="p-3 font-medium"><Link href={a.url} className="underline">{a.title}</Link></td><td className="p-3">{a.body}</td><td className="p-3 whitespace-nowrap">{when(a.created_at)}</td>
          <td className="p-3">{a.read_at ? <Badge>Read</Badge> : <Badge tone={a.tier === 'urgent' ? 'warn' : 'gold'}>{a.tier === 'urgent' ? 'Urgent, unread' : 'Unread'}</Badge>}</td></tr>))}</Table>)}
  </>);
}
