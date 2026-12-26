import Link from 'next/link';
import { Badge, Card, Empty, Head, Table } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { door, requireStaff } from '@/server/session';
import { day } from '@/lib/dates';

type Row = { id: string; number: string; status: string; check_in: string; check_out: string; guests: number; listing: string; customer: string | null; total_cents: number; paid_cents: number; hold: boolean; missing?: string };
type Now = { arrivals: Row[]; in_house: Row[]; departures: Row[]; owed: Row[]; holds: Row[] };
const List = ({ id, rows, empty, money }: { id: string; rows: Row[]; empty: string; money?: boolean }) => (rows.length === 0 ? <Empty>{empty}</Empty> : (
  <Table head={['Stay', 'Place', 'Guest', 'Check-in', 'Check-out', money ? 'Owed' : 'Guests']} list={{ id: `now-${id}` }}>{rows.map((r) => (
    <tr key={r.id} className="border-b border-[var(--line)]"><td className="p-3 font-medium"><Link href={`/staff/requests/${r.id}`} className="underline">{r.number}</Link>{r.missing === undefined ? null : r.missing ? <span className="block mt-1 font-normal"><Badge tone="warn">Not yet</Badge><span className="block text-xs mt-1 first-letter:uppercase">{r.missing}</span></span> : <span className="block mt-1"><Badge tone="dark">Good to go</Badge></span>}</td><td className="p-3">{r.listing}</td><td className="p-3">{r.customer ?? ''}</td>
      <td className="p-3 whitespace-nowrap">{day(r.check_in)}</td><td className="p-3 whitespace-nowrap">{day(r.check_out)}</td><td className="p-3">{money ? <Badge tone="warn">{dollars(Math.max(r.total_cents - r.paid_cents, 0), true)}</Badge> : r.guests}</td></tr>))}</Table>));

// Bookings, Now: who arrives, who is in the house, who leaves, and what is owed.
export default async function NowPage() {
  const staff = await requireStaff('/staff/now');
  const n = await door<Now>(staff, 'staff_read', 'now');
  return (<>
    <Head title="Now" lead="Today and tomorrow: arrivals, departures, money owed and holds to release." />
    <Card title={`Arriving (${n.arrivals.length})`}><List id="arrivals" rows={n.arrivals} empty="Nobody arrives today or tomorrow." /></Card>
    <Card title={`In the house (${n.in_house.length})`}><List id="in-house" rows={n.in_house} empty="No guest is checked in." /></Card>
    <Card title={`Leaving (${n.departures.length})`}><List id="departures" rows={n.departures} empty="Nobody leaves today or tomorrow." /></Card>
    <Card title={`Owed (${n.owed.length})`} warn={n.owed.length > 0}><List id="owed" rows={n.owed} empty="Every accepted stay is paid." money /></Card>
    <Card title={`Deposit holds to release (${n.holds.length})`}><List id="holds" rows={n.holds} empty="No hold is waiting." /></Card>
  </>);
}
