import Link from 'next/link';
import { Chips } from '@/features/portal/Chips';
import { Badge, btn, Empty, Flash, Head, statusTone, Table, when, words } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';
import { LeadDashboard } from '@almash/kit/lead-dashboard/view';
import { rangeOf, type LeadDashboardData } from '@almash/kit/lead-dashboard';
import '@almash/kit/lead-dashboard/lead-dashboard.css';
import { gateTotals, heldLine, nextLine, type GateDay } from '@almash/kit/leads';
import { leadFrom } from '@/features/leads/words';
import { leadNext } from '@/server/actions/staff';
import { LeadDuplicates } from '@/features/staff/LeadDuplicates';

type Row = { id: string; created_at: string; status: string; source: string; form: string; claim_until: string | null; follow_up_at: string | null; name: string | null; has_email: boolean; phone_masked: string | null; owner: string | null; role_hint: string | null; market: string | null; booking_id: string | null; held_by: string | null; heat: { score: number; why: string[] } };
const CLOSED = new Set(['won', 'lost', 'spam', 'merged']);
const heldWords = (r: Row) => (r.owner ? heldLine(r) : 'Nobody');
const FILTERS = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'];
export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ status?: string; view?: string; range?: string; sort?: string; error?: string }> }) {
  const staff = await requireStaff('/staff/leads');
  const q = await searchParams, mayDash = ['admin', 'sales', 'finance'].includes(staff.role), dash = mayDash && q.view === 'dashboard';
  const status = FILTERS.includes(q.status ?? '') ? q.status! : null;
  const newest = q.sort === 'newest', order = (n: boolean) => { const u = new URLSearchParams({ ...(status ? { status } : {}), ...(n ? { sort: 'newest' } : {}) }).toString(); return `/staff/leads${u ? `?${u}` : ''}`; };
  const chips = <Chips label="Status" items={[{ href: '/staff/leads', label: 'All', on: !dash && !status }, ...FILTERS.map((f) => ({ href: `/staff/leads?status=${f}`, label: f, on: !dash && status === f })), ...(mayDash ? [{ href: '/staff/leads?view=dashboard', label: 'Dashboard', on: dash }] : [])]} />;
  if (dash) {
    const d = await door<LeadDashboardData>(staff, 'staff_read', 'lead_dashboard', { range: rangeOf(q.range) });
    return (<><Head title="Leads" lead="Every way people reach us, and what became of them." />{chips}<LeadDashboard d={d} base="/staff/leads?view=dashboard" words={{ request: 'Booking requests', win: 'Paid bookings' }} /></>);
  }
  const works = ['admin', 'sales', 'guest_support'].includes(staff.role);
  const [rows, box] = await Promise.all([door<Row[]>(staff, 'staff_read', 'leads', { ...(status ? { status } : {}), ...(newest ? { sort: 'newest' } : {}) }), works ? door<GateDay[]>(staff, 'staff_read', 'lead_box') : []]);
  const t = gateTotals(box);
  return (<>
    <Head title="Leads" lead="Every form, also one started and not sent, phone numbers left on the photos, prize claims and missed calls. The hottest come first with the reason. Phone numbers are masked in lists.">
      {works && <form action={leadNext}><button className={btn}>Take the next free lead</button></form>}</Head>
    <Flash sp={{ error: q.error }} />
    <LeadDuplicates staff={staff} />
    {chips}
    <p className="flex flex-wrap gap-4 mb-4 text-sm">{([['Hottest first', false], ['Newest first', true]] as const).map(([label, n]) => <Link key={label} href={order(n)} aria-current={newest === n ? 'true' : undefined} className={`py-1 ${newest === n ? 'font-semibold' : 'underline'}`}>{label}</Link>)}</p>
    {t.shown > 0 && <p className="mb-4 text-sm text-[var(--text-2)]" data-testid="box-report">Phone box on the photos, last 30 days: asked {t.shown}, gave a number {t.given}, skipped {t.skipped}, closed {t.closed}.</p>}
    {rows.length === 0 ? <Empty>No leads here yet. They arrive from the site forms, the phone box on the photos, the prize wheel and missed calls.</Empty> : (
      <Table head={['Name', 'Heat', 'From', 'They are', 'Contact', 'Owner', 'Status', 'Arrived']}>{rows.map((r) => (
        <tr key={r.id} className="border-b border-gray-100">
          <td className="p-3 font-medium"><Link href={`/staff/leads/${r.id}`} className="underline">{r.name ?? 'No name yet'}</Link> {r.held_by && <Badge>Open with {r.held_by}</Badge>}</td>
          <td className="p-3 min-w-48">{r.heat.why.length > 0 ? <><Badge tone={r.heat.score >= 60 ? 'gold' : 'plain'}>{r.heat.score}</Badge><span className="block text-xs mt-1 text-[var(--text-2)]">{r.heat.why.slice(0, 3).join(', ')}</span></> : ''}</td>
          <td className="p-3">{leadFrom(r)}</td><td className="p-3 capitalize">{words(r.role_hint)}{r.market ? `, ${r.market}` : ''}</td>
          <td className="p-3 whitespace-nowrap">{r.has_email ? 'Email' : ''}{r.has_email && r.phone_masked ? ', ' : ''}{r.phone_masked ?? ''}</td>
          <td className="p-3">{r.owner || CLOSED.has(r.status) ? heldWords(r) : <Badge tone="warn">Free to take</Badge>}{nextLine(r) && <span className="block text-xs mt-1 text-[var(--text-2)]">{nextLine(r)}</span>}</td><td className="p-3"><Badge tone={statusTone(r.status)}>{r.status}</Badge></td><td className="p-3 whitespace-nowrap">{when(r.created_at)}</td>
        </tr>))}</Table>)}
  </>);
}
