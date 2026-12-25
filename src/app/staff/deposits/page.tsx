import Link from 'next/link';
import { Badge, Card, Empty, Head, Table, when } from '@/features/portal/ui';
import { HoldLabels, type Blocker } from '@/features/portal/HoldWaits';
import { dollars } from '@/lib/money';
import { door, requireStaff } from '@/server/session';
import { day } from '@/lib/dates';

type Row = { payment_id: string; booking_id: string; number: string; listing: string; check_out: string; amount_cents: number; held_at: string; turnover: string; damage_found: boolean; open_charges: number; past_check_out: boolean; blockers: Blocker[] };
// Every deposit hold still on a guest's card, oldest check-out first. Ready means the guest has left, the crew is done and
// nothing waits: no charge or claim, no damage, nobody wrote about damage and nothing is owed (app.deposit_blockers).
// Finance releases a hold from the stay page: the link opens it.
export default async function Deposits() {
  const staff = await requireStaff('/staff/deposits');
  const rows = await door<Row[]>(staff, 'staff_read', 'deposits');
  const ready = (r: Row) => r.past_check_out && r.turnover === 'done' && r.blockers.length === 0;
  return (<>
    <Head title="Deposits" lead="Holds still on a guest's card. A hold is not money received. Open a stay to read what its hold waits for, or to release it." />
    <Card>{rows.length === 0 ? <Empty>No deposit holds are open.</Empty> : (
      <Table head={['Check-out', 'Stay', 'Place', 'Hold', 'Crew', 'Waits for', 'State']}>{rows.map((r) => (
        <tr key={r.payment_id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{day(r.check_out)}</td>
          <td className="p-3"><Link href={`/staff/requests/${r.booking_id}#deposit`} className="underline">{r.number}</Link></td><td className="p-3">{r.listing}</td>
          <td className="p-3 whitespace-nowrap">{dollars(r.amount_cents)}<span className="block text-xs text-[var(--text-2)]">since {when(r.held_at)}</span></td>
          <td className="p-3 first-letter:uppercase">{r.turnover === 'none' ? 'No turnover' : r.turnover}{r.damage_found && <> <Badge tone="warn">damage found</Badge></>}</td>
          <td className="p-3 min-w-56"><HoldLabels rows={r.blockers} /></td>
          <td className="p-3">{ready(r) ? <Badge tone="gold">Ready to release</Badge> : <Badge>{r.past_check_out ? 'Waiting' : 'Stay not over'}</Badge>}</td></tr>))}</Table>)}</Card>
  </>);
}
