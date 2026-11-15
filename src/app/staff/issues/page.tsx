import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, Card, Empty, Head, Table, when } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';

type Row = { id: string; number: string; listing: string; label: string; urgent: boolean; on_arrival: boolean; status: string; body: string; at: string; by: string | null };
const STATE: Record<string, string> = { open: 'new', working: 'on it', resolved: 'fixed' };
// Problems guests report from their stay page. Urgent ones first (cannot get in, safety, water, heating).
export default async function Issues() {
  const staff = await requireStaff('/staff/issues');
  if (!['admin', 'guest_support', 'operations'].includes(staff.role)) redirect('/staff');
  const rows = await door<Row[]>(staff, 'staff_read', 'issues', {});
  return (<>
    <Head title="Problems" lead="What guests report during a stay. Answer each one: the guest reads it on their stay page and by email. Fixed ones stay here for 14 days." />
    <Card>{rows.length === 0 ? <Empty>No problems reported. Good.</Empty> : (
      <Table head={['Reported', 'Stay', 'Place', 'What', 'State', 'Handled by']}>{rows.map((r) => (
        <tr key={r.id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap"><Link href={`/staff/issues/${r.id}`} className="underline">{when(r.at)}</Link></td><td className="p-3">{r.number}</td><td className="p-3">{r.listing}</td>
          <td className="p-3">{r.urgent && <Badge tone="warn">urgent</Badge>} {r.label}{r.on_arrival ? ' (on arrival)' : ''}<span className="block text-[var(--text-2)]">{r.body}</span></td>
          <td className="p-3"><Badge tone={r.status === 'resolved' ? 'dark' : r.status === 'open' ? 'gold' : 'plain'}>{STATE[r.status] ?? r.status}</Badge></td><td className="p-3">{r.by ?? ''}</td></tr>))}</Table>)}</Card>
  </>);
}
