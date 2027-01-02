import Link from 'next/link';
import { mayDo } from '@/server/mobile/staff/actions';
import { Chips } from '@/features/portal/Chips';
import { Badge, btn, btn2, Empty, Head, statusTone, Table, when, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { door, requireStaff } from '@/server/session';
import { dayRange } from '@/lib/dates';

type Row = { id: string; number: string; status: string; check_in: string; check_out: string; guests: number; placed_at: string; estimate_cents: number; listing: string; customer: string | null; conflicts: number };
const FILTERS = ['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out', 'completed', 'declined', 'cancelled'];
export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await requireStaff('/staff/requests');
  const status = FILTERS.includes((await searchParams).status ?? '') ? (await searchParams).status! : null;
  const rows = await door<Row[]>(staff, 'staff_read', 'requests', status ? { status } : {});
  return (<>
    <Head title="Stay requests" lead="Newest first. A request that clashes with a block or another stay says so."><Link href="/staff/records" className={btn2}>Search and files</Link>{mayDo(staff.role, 'booking_create') && <Link href="/staff/requests/new" className={btn}>New request by phone</Link>}</Head>
    <Chips label="Status" items={[{ href: '/staff/requests', label: 'All', on: !status }, ...FILTERS.map((f) => ({ href: `/staff/requests?status=${f}`, label: words(f), on: status === f }))]} />
    {rows.length === 0 ? <Empty>No requests here yet. They arrive from the listing pages.</Empty> : (
      <Table head={['Request', 'Place', 'Guest', 'Dates', 'Guests', 'Estimate', 'Status', 'Asked']} list={{ filters: [] }}>{rows.map((r) => (
        <tr key={r.id} className="border-b border-gray-100">
          <td className="p-3 font-medium"><Link href={`/staff/requests/${r.id}`} className="underline rowlink" data-guide="request-open">{r.number}</Link></td><td className="p-3">{r.listing}</td><td className="p-3">{r.customer}</td>
          <td className="p-3 whitespace-nowrap">{dayRange(r.check_in, r.check_out)} {r.conflicts > 0 && <Badge tone="warn">Dates clash</Badge>}</td><td className="p-3">{r.guests}</td><td className="p-3">{dollars(r.estimate_cents)}</td>
          <td className="p-3"><Badge tone={statusTone(r.status)}>{words(r.status)}</Badge></td><td className="p-3 whitespace-nowrap">{when(r.placed_at)}</td>
        </tr>))}</Table>)}
  </>);
}
