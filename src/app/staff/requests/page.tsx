import Link from 'next/link';
import { Badge, Empty, Head, statusTone, Table, when, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { door, requireStaff } from '@/server/session';

type Row = { id: string; number: string; status: string; check_in: string; check_out: string; guests: number; placed_at: string; estimate_cents: number; listing: string; customer: string | null; conflicts: number };
const FILTERS = ['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out', 'completed', 'declined', 'cancelled'];
export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await requireStaff('/staff/requests');
  const status = FILTERS.includes((await searchParams).status ?? '') ? (await searchParams).status! : null;
  const rows = await door<Row[]>(staff, 'staff_read', 'requests', status ? { status } : {});
  return (<>
    <Head title="Stay requests" lead="Newest first. A request that clashes with a block or another stay says so."><Link href="/staff/records" className="px-4 py-2 border border-[var(--black)] text-sm font-medium bg-[var(--bg)]">Search and files</Link><Link href="/staff/requests/new" className="px-4 py-2 bg-[var(--black)] text-[var(--white)] text-sm font-medium">New request by phone</Link></Head>
    <p className="flex flex-wrap gap-2 mb-4"><Link href="/staff/requests" aria-current={!status ? 'page' : undefined} className={`px-3 py-1.5 text-sm border ${!status ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]' : 'bg-white border-gray-300'}`}>All</Link>
      {FILTERS.map((f) => <Link key={f} href={`/staff/requests?status=${f}`} aria-current={status === f ? 'page' : undefined} className={`px-3 py-1.5 text-sm border capitalize ${status === f ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]' : 'bg-white border-gray-300'}`}>{words(f)}</Link>)}</p>
    {rows.length === 0 ? <Empty>No requests here yet. They arrive from the listing pages.</Empty> : (
      <Table head={['Request', 'Place', 'Guest', 'Dates', 'Guests', 'Estimate', 'Status', 'Asked']}>{rows.map((r) => (
        <tr key={r.id} className="border-b border-gray-100">
          <td className="p-3 font-medium"><Link href={`/staff/requests/${r.id}`} className="underline" data-guide="request-open">{r.number}</Link></td><td className="p-3">{r.listing}</td><td className="p-3">{r.customer}</td>
          <td className="p-3 whitespace-nowrap">{r.check_in} to {r.check_out} {r.conflicts > 0 && <Badge tone="warn">Dates clash</Badge>}</td><td className="p-3">{r.guests}</td><td className="p-3">{dollars(r.estimate_cents)}</td>
          <td className="p-3"><Badge tone={statusTone(r.status)}>{words(r.status)}</Badge></td><td className="p-3 whitespace-nowrap">{when(r.placed_at)}</td>
        </tr>))}</Table>)}
  </>);
}
