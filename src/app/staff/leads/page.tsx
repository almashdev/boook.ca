import Link from 'next/link';
import { Badge, Empty, Head, statusTone, Table, when, words } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';
import { LeadDuplicates } from '@/features/staff/LeadDuplicates';

type Row = { id: string; created_at: string; status: string; source: string; name: string | null; has_email: boolean; phone_masked: string | null; owner: string | null; role_hint: string | null; market: string | null; booking_id: string | null; held_by: string | null };
const FILTERS = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'];
export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await requireStaff('/staff/leads');
  const status = FILTERS.includes((await searchParams).status ?? '') ? (await searchParams).status! : null;
  const rows = await door<Row[]>(staff, 'staff_read', 'leads', status ? { status } : {});
  return (<>
    <Head title="Leads" lead="Every form, prize claim and missed call, newest first. Phone numbers are masked in lists." />
    <LeadDuplicates staff={staff} />
    <p className="flex flex-wrap gap-2 mb-4"><Link href="/staff/leads" aria-current={!status ? 'page' : undefined} className={`px-3 py-1.5 text-sm border ${!status ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]' : 'bg-white border-gray-300'}`}>All</Link>
      {FILTERS.map((f) => <Link key={f} href={`/staff/leads?status=${f}`} aria-current={status === f ? 'page' : undefined} className={`px-3 py-1.5 text-sm border capitalize ${status === f ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]' : 'bg-white border-gray-300'}`}>{f}</Link>)}</p>
    {rows.length === 0 ? <Empty>No leads here yet. They arrive from the site forms, the prize wheel and missed calls.</Empty> : (
      <Table head={['Name', 'From', 'They are', 'Contact', 'Owner', 'Status', 'Arrived']}>{rows.map((r) => (
        <tr key={r.id} className="border-b border-gray-100">
          <td className="p-3 font-medium"><Link href={`/staff/leads/${r.id}`} className="underline">{r.name ?? 'Caller'}</Link> {r.held_by && <Badge>Open with {r.held_by}</Badge>}</td>
          <td className="p-3 capitalize">{words(r.source)}</td><td className="p-3 capitalize">{words(r.role_hint)}{r.market ? `, ${r.market}` : ''}</td>
          <td className="p-3 whitespace-nowrap">{r.has_email ? 'Email' : ''}{r.has_email && r.phone_masked ? ', ' : ''}{r.phone_masked ?? ''}</td>
          <td className="p-3">{r.owner ?? <Badge tone="warn">No owner</Badge>}</td><td className="p-3"><Badge tone={statusTone(r.status)}>{r.status}</Badge></td><td className="p-3 whitespace-nowrap">{when(r.created_at)}</td>
        </tr>))}</Table>)}
  </>);
}
