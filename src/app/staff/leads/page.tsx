import Link from 'next/link';
import { Chips } from '@/features/portal/Chips';
import { Badge, btn, Empty, Flash, Head, statusTone, Table, when, words } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';
import { LeadDashboard } from '@almash/kit/lead-dashboard/view';
import { rangeOf, type LeadDashboardData } from '@almash/kit/lead-dashboard';
import '@almash/kit/lead-dashboard/lead-dashboard.css';
import { gateTotals, heldLine, nextLine, type GateDay } from '@almash/kit/leads';
import { bookedCalls, LEAD_FORM_NAMES, leadFrom, phoneSteps } from '@/features/leads/words';
import { callTime, callWhen } from '@/lib/call-times';
import { leadFollowupSend, leadNext, mailCustomer } from '@/server/actions/staff';
import { MailAside } from '@almash/kit/mail-in/MailAside';
import type { MailRow } from '@almash/kit/mail-in/MailList';
import { LeadDuplicates } from '@/features/staff/LeadDuplicates';

type Row = { id: string; created_at: string; status: string; source: string; form: string; claim_until: string | null; follow_up_at: string | null; opens_at: string | null; name: string | null; has_email: boolean; phone_masked: string | null; owner: string | null; role_hint: string | null; market: string | null; booking_id: string | null; held_by: string | null; heat: { score: number; why: string[] } };
const CLOSED = new Set(['won', 'lost', 'spam', 'merged']);
const heldWords = (r: Row) => (r.owner ? heldLine(r) : 'Nobody');
const FILTERS = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'];
export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ status?: string; view?: string; range?: string; sort?: string; before?: string; error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/leads');
  const q = await searchParams, mayDash = ['admin', 'sales', 'finance'].includes(staff.role), dash = mayDash && q.view === 'dashboard';
  const status = FILTERS.includes(q.status ?? '') ? q.status! : null;
  const newest = q.sort === 'newest', order = (n: boolean) => { const u = new URLSearchParams({ ...(status ? { status } : {}), ...(n ? { sort: 'newest' } : {}) }).toString(); return `/staff/leads${u ? `?${u}` : ''}`; };
  const works = ['admin', 'sales', 'guest_support'].includes(staff.role), quiet = works && q.view === 'quiet', calls = works && q.view === 'calls', mail = ['admin', 'guest_support'].includes(staff.role), aside = mail && q.view === 'aside', plain = !dash && !quiet && !calls && !aside;
  const chips = <Chips label="Status" items={[{ href: '/staff/leads', label: 'All', on: plain && !status }, ...FILTERS.map((f) => ({ href: `/staff/leads?status=${f}`, label: f, on: plain && status === f })), ...(works ? [{ href: '/staff/leads?view=quiet', label: 'Went quiet', on: quiet }, { href: '/staff/leads?view=calls', label: 'Booked calls', on: calls }] : []), ...(mail ? [{ href: '/staff/leads?view=aside', label: 'Set aside', on: aside }] : []), ...(mayDash ? [{ href: '/staff/leads?view=dashboard', label: 'Dashboard', on: dash }] : [])]} />;
  if (dash) {
    const d = await door<LeadDashboardData>(staff, 'staff_read', 'lead_dashboard', { range: rangeOf(q.range) });
    return (<><Head title="Leads" lead="Every way people reach us, and what became of them." />{chips}<LeadDashboard d={d} base="/staff/leads?view=dashboard" words={{ request: 'Booking requests', win: 'Paid bookings' }} /></>);
  }
  if (aside) {
    const { rows } = await door<{ rows: MailRow[] }>(staff, 'staff_read', 'mail_aside', { before: q.before ?? '' });
    return (<><Head title="Leads" lead="Emails nobody has to answer, with the reason. Is one from a customer? Say so." />{chips}<MailAside rows={rows} time={when} customer={mailCustomer} older={rows.length === 50 ? `/staff/leads?view=aside&before=${encodeURIComponent(rows[49]!.at)}` : undefined}
      look={{ list: 'divide-y divide-[var(--line)] bg-[var(--bg)] border border-[var(--line)] px-4', row: 'py-4 grid gap-1 text-sm justify-items-start', title: 'font-semibold', note: 'text-[var(--text-2)]', warn: 'text-xs font-semibold', body: 'mt-2', main: btn, empty: 'border border-dashed border-[var(--grey-300)] bg-[var(--bg)] p-6 text-center text-[var(--text-2)]' }} /></>);
  }
  if (quiet) {
    const d = await door<{ ready: boolean; people: Array<{ id: string; name: string | null; last_contact_at: string }>; phone: { people: number; texts: boolean } }>(staff, 'staff_read', 'lead_followups');
    return (<><Head title="Leads" lead="We were in touch and they did not come back. One email asks if they still need help." />{chips}<Flash sp={{ error: q.error, ok: q.ok }} />
      <p className="mb-4 text-sm" data-testid="phone-steps">{phoneSteps(d.phone)}</p>
      {d.people.length === 0 ? <Empty>Nobody went quiet. A lead shows here two days after our last contact.</Empty> : <form action={leadFollowupSend} className="grid gap-3 max-w-2xl"><input type="hidden" name="back" value="/staff/leads?view=quiet" />
        <ul className="divide-y divide-[var(--line)] text-sm bg-white border border-[var(--line)] px-4">{d.people.map((p) => <li key={p.id} className="py-3 flex items-center gap-3"><input type="checkbox" name="ids" value={p.id} defaultChecked aria-label={p.name ?? 'No name yet'} className="w-5 h-5" /><Link href={`/staff/leads/${p.id}`} className="underline">{p.name ?? 'No name yet'}</Link><span className="ml-auto text-[var(--text-2)]">Last contact {when(p.last_contact_at)}</span></li>)}</ul>
        {d.ready ? <div><button className={btn}>Ask if they still need help</button></div> : <p className="text-sm">The email needs our mailing address. An Admin adds it in Settings.</p>}</form>}</>);
  }
  if (calls) {
    const d = await door<{ on: boolean; open: number; calls: Array<{ id: string; lead_id: string; name: string | null; form: string; slot_at: string; minutes: number; owner: string | null }> }>(staff, 'staff_read', 'lead_meetings');
    return (<><Head title="Leads" lead="Calls that owners and partners booked from our weekly hours. Call them at that time, then save what came of it on the lead." />{chips}
      <p className="mb-4 text-sm">{bookedCalls(d)}</p>
      {d.calls.length === 0 ? <Empty>No call is booked.</Empty> : <Table head={['When', 'Who', 'From', 'Owner']} list={{ sort: false, filters: [] }}>{d.calls.map((c) => <tr key={c.id} className="border-b border-gray-100"><td className="p-3 whitespace-nowrap">{callWhen(c.slot_at)}</td><td className="p-3 font-medium"><Link href={`/staff/leads/${c.lead_id}`} className="underline">{c.name ?? 'No name yet'}</Link></td><td className="p-3">{LEAD_FORM_NAMES[c.form] ?? c.form}</td><td className="p-3">{c.owner ?? 'Nobody yet'}</td></tr>)}</Table>}</>);
  }
  const [rows, box] = await Promise.all([door<Row[]>(staff, 'staff_read', 'leads', { ...(status ? { status } : {}), ...(newest ? { sort: 'newest' } : {}) }), works ? door<GateDay[]>(staff, 'staff_read', 'lead_box') : []]);
  const t = gateTotals(box);
  return (<>
    <Head title="Leads" lead="Forms, started forms, phone numbers, prize claims and missed calls. The hottest are first.">
      {works && <form action={leadNext}><button className={btn}>Take the next available lead</button></form>}</Head>
    <Flash sp={{ error: q.error }} />
    <LeadDuplicates staff={staff} />
    {chips}
    <p className="flex flex-wrap gap-4 mb-4 text-sm">{([['Hottest first', false], ['Newest first', true]] as const).map(([label, n]) => <Link key={label} href={order(n)} aria-current={newest === n ? 'true' : undefined} className={`py-1 ${newest === n ? 'font-semibold' : 'underline'}`}>{label}</Link>)}</p>
    {t.shown > 0 && <p className="mb-4 text-sm text-[var(--text-2)]" data-testid="box-report">Phone box on the photos, last 30 days: asked {t.shown}, gave a number {t.given}, skipped {t.skipped}, closed {t.closed}.</p>}
    {rows.length === 0 ? <Empty>No leads here yet. They arrive from the site forms and missed calls.</Empty> : (
      <Table head={['Name', 'Heat', 'From', 'They are', 'Contact', 'Owner', 'Status', 'Arrived']} list={{ sort: false, filters: [] }}>{rows.map((r) => (
        <tr key={r.id} className="border-b border-gray-100">
          <td className="p-3 font-medium"><Link href={`/staff/leads/${r.id}`} className="underline">{r.name ?? 'No name yet'}</Link> {r.held_by && <Badge>Open with {r.held_by}</Badge>}</td>
          <td className="p-3 min-w-48">{r.heat.why.length > 0 ? <><Badge tone={r.heat.score >= 60 ? 'gold' : 'plain'}>{r.heat.score}</Badge><span className="block text-xs mt-1 text-[var(--text-2)]">{r.heat.why.slice(0, 3).join(', ')}</span></> : ''}</td>
          <td className="p-3">{leadFrom(r)}</td><td className="p-3 capitalize">{words(r.role_hint)}{r.market ? `, ${r.market}` : ''}</td>
          <td className="p-3 whitespace-nowrap">{r.has_email ? 'Email' : ''}{r.has_email && r.phone_masked ? ', ' : ''}{r.phone_masked ?? ''}</td>
          <td className="p-3">{r.owner || CLOSED.has(r.status) ? heldWords(r) : r.opens_at ? <Badge>Opens to you at {callTime(r.opens_at)}</Badge> : <Badge tone="warn">Available</Badge>}{nextLine(r) && <span className="block text-xs mt-1 text-[var(--text-2)]">{nextLine(r)}</span>}</td><td className="p-3"><Badge tone={statusTone(r.status)}>{r.status}</Badge></td><td className="p-3 whitespace-nowrap">{when(r.created_at)}</td>
        </tr>))}</Table>)}
  </>);
}
