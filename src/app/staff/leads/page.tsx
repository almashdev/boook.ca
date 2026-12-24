import Link from 'next/link';
import { Badge, Empty, Head, statusTone, Table, when, words } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';
import { LeadDashboard } from '@almash/kit/lead-dashboard/view';
import { rangeOf, type LeadDashboardData } from '@almash/kit/lead-dashboard';
import '@almash/kit/lead-dashboard/lead-dashboard.css';
import { LeadDuplicates } from '@/features/staff/LeadDuplicates';

type Row = { id: string; created_at: string; status: string; source: string; name: string | null; has_email: boolean; phone_masked: string | null; owner: string | null; role_hint: string | null; market: string | null; booking_id: string | null; held_by: string | null; heat: { score: number; why: string[] } };
const FILTERS = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'];
export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ status?: string; view?: string; range?: string; sort?: string }> }) {
  const staff = await requireStaff('/staff/leads');
  const q = await searchParams, mayDash = ['admin', 'sales', 'finance'].includes(staff.role), dash = mayDash && q.view === 'dashboard';
  const status = FILTERS.includes(q.status ?? '') ? q.status! : null;
  const newest = q.sort === 'newest', order = (n: boolean) => { const u = new URLSearchParams({ ...(status ? { status } : {}), ...(n ? { sort: 'newest' } : {}) }).toString(); return `/staff/leads${u ? `?${u}` : ''}`; };
  const chips = <p className="flex flex-wrap gap-2 mb-4">{[{ href: '/staff/leads', label: 'All', on: !dash && !status }, ...FILTERS.map((f) => ({ href: `/staff/leads?status=${f}`, label: f, on: !dash && status === f })), ...(mayDash ? [{ href: '/staff/leads?view=dashboard', label: 'Dashboard', on: dash }] : [])].map((x) => <Link key={x.href} href={x.href} aria-current={x.on ? 'page' : undefined} className={`px-3 py-1.5 text-sm border capitalize ${x.on ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]' : 'bg-white border-gray-300'}`}>{x.label}</Link>)}</p>;
  if (dash) {
    const d = await door<LeadDashboardData>(staff, 'staff_read', 'lead_dashboard', { range: rangeOf(q.range) });
    return (<><Head title="Leads" lead="Every way people reach us, and what became of them." />{chips}<LeadDashboard d={d} base="/staff/leads?view=dashboard" words={{ request: 'Booking requests', win: 'Paid bookings' }} /></>);
  }
  const rows = await door<Row[]>(staff, 'staff_read', 'leads', { ...(status ? { status } : {}), ...(newest ? { sort: 'newest' } : {}) });
  return (<>
    <Head title="Leads" lead="Every form, prize claim and missed call, the hottest first with the reason. Phone numbers are masked in lists." />
    <LeadDuplicates staff={staff} />
    {chips}
    <p className="flex flex-wrap gap-4 mb-4 text-sm">{([['Hottest first', false], ['Newest first', true]] as const).map(([label, n]) => <Link key={label} href={order(n)} aria-current={newest === n ? 'true' : undefined} className={`py-1 ${newest === n ? 'font-semibold' : 'underline'}`}>{label}</Link>)}</p>
    {rows.length === 0 ? <Empty>No leads here yet. They arrive from the site forms, the prize wheel and missed calls.</Empty> : (
      <Table head={['Name', 'Heat', 'From', 'They are', 'Contact', 'Owner', 'Status', 'Arrived']}>{rows.map((r) => (
        <tr key={r.id} className="border-b border-gray-100">
          <td className="p-3 font-medium"><Link href={`/staff/leads/${r.id}`} className="underline">{r.name ?? 'Caller'}</Link> {r.held_by && <Badge>Open with {r.held_by}</Badge>}</td>
          <td className="p-3 min-w-48">{r.heat.why.length > 0 ? <><Badge tone={r.heat.score >= 60 ? 'gold' : 'plain'}>{r.heat.score}</Badge><span className="block text-xs mt-1 text-[var(--text-2)]">{r.heat.why.slice(0, 3).join(', ')}</span></> : ''}</td>
          <td className="p-3 capitalize">{words(r.source)}</td><td className="p-3 capitalize">{words(r.role_hint)}{r.market ? `, ${r.market}` : ''}</td>
          <td className="p-3 whitespace-nowrap">{r.has_email ? 'Email' : ''}{r.has_email && r.phone_masked ? ', ' : ''}{r.phone_masked ?? ''}</td>
          <td className="p-3">{r.owner ?? <Badge tone="warn">No owner</Badge>}</td><td className="p-3"><Badge tone={statusTone(r.status)}>{r.status}</Badge></td><td className="p-3 whitespace-nowrap">{when(r.created_at)}</td>
        </tr>))}</Table>)}
  </>);
}
