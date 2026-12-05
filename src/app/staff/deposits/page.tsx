import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, Card, Empty, Head, Table, when } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { door, requireStaff } from '@/server/session';

type Row = { payment_id: string; booking_id: string; number: string; listing: string; check_out: string; amount_cents: number; held_at: string; turnover: string; damage_found: boolean; open_charges: number; past_check_out: boolean };
// Every deposit hold still on a guest's card, oldest check-out first. Ready means the guest has left, the crew is done and no charge is open.
// Finance releases a hold from the stay page: the link opens it.
export default async function Deposits() {
  const staff = await requireStaff('/staff/deposits');
  if (!['admin', 'finance', 'operations', 'guest_support'].includes(staff.role)) redirect('/staff');
  const rows = await door<Row[]>(staff, 'staff_read', 'deposits');
  const ready = (r: Row) => r.past_check_out && r.turnover === 'done' && r.open_charges === 0 && !r.damage_found;
  return (<>
    <Head title="Deposits" lead="Holds still on a guest's card. A hold is not money received. Ready ones can be released: open the stay and release it." />
    <Card>{rows.length === 0 ? <Empty>No deposit holds are open.</Empty> : (
      <Table head={['Check-out', 'Stay', 'Place', 'Hold', 'Crew', 'Charges', 'State']}>{rows.map((r) => (
        <tr key={r.payment_id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{r.check_out}</td>
          <td className="p-3"><Link href={`/staff/requests/${r.booking_id}`} className="underline">{r.number}</Link></td><td className="p-3">{r.listing}</td>
          <td className="p-3 whitespace-nowrap">{dollars(r.amount_cents)}<span className="block text-xs text-[var(--text-2)]">since {when(r.held_at)}</span></td>
          <td className="p-3">{r.turnover === 'none' ? 'No turnover' : r.turnover}{r.damage_found && <> <Badge tone="warn">damage found</Badge></>}</td>
          <td className="p-3">{r.open_charges > 0 ? <Badge tone="warn">{r.open_charges} open</Badge> : 'None open'}</td>
          <td className="p-3">{ready(r) ? <Badge tone="gold">Ready to release</Badge> : <Badge>{r.past_check_out ? 'Waiting' : 'Stay not over'}</Badge>}</td></tr>))}</Table>)}</Card>
  </>);
}
