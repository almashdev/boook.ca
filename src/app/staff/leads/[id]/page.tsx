import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, statusTone, when, words } from '@/features/portal/ui';
import { emailLead, leadAssign, leadCall, leadNote, leadStatus } from '@/server/actions/staff';
import { phoneWords } from '@/lib/phone';
import { door, requireStaff } from '@/server/session';
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box';
import '@almash/kit/ui/lead-email.css';

type Lead = { id: string; created_at: string; name: string | null; email: string | null; phone: string | null; message: string | null; source: string; status: string; owner_id: string | null; owner: string | null; role_hint: string | null; market: string | null;
  detail: Record<string, unknown>; booking_id: string | null; booking_number: string | null; next_step: string | null; path: string | null; held_by_name: string | null; heat: { score: number; why: string[] };
  staff: Array<{ id: string; name: string; role: string }>; notes: Array<{ at: string; body: string; author: string | null; via: string }> };
const STATUSES = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'];

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/leads/${id}`);
  const l = await door<Lead | null>(staff, 'staff_read', 'lead', { id });
  if (!l) notFound();
  // lead hold: whoever opens it first keeps it for a few minutes, so two people do not answer the same person
  const hold = await door<{ held: boolean; held_by?: string }>(staff, 'staff_do', 'lead_hold', { id }).catch(() => ({ held: true } as { held: boolean; held_by?: string }));
  const back = `/staff/leads/${l.id}`;
  return (<>
    <Head title={l.name ?? 'Caller'} lead={`From ${words(l.source)}, ${when(l.created_at)}`}><Badge tone={statusTone(l.status)}>{l.status}</Badge></Head>
    <Flash sp={await searchParams} />
    {l.heat.why.length > 0 && <p className="mb-4 text-sm"><Badge tone={l.heat.score >= 60 ? 'gold' : 'plain'}>Heat {l.heat.score}</Badge> {l.heat.why.join(', ')}.</p>}
    {!hold.held && <Card warn><p className="text-sm"><strong>{hold.held_by ?? 'A colleague'} has this lead open now.</strong> Check with them before you call or write.</p></Card>}
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title="The person">
        <dl className="text-sm divide-y divide-gray-100">{([['Email', l.email ?? ''], ['Phone', phoneWords(l.phone)], ['They are', words(l.role_hint)], ['City or market', l.market ?? ''], ['Sent from', l.path ?? ''], ['Message', l.message ?? ''],
          ...Object.entries(l.detail ?? {}).filter(([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean').map(([k, v]) => [words(k), String(v)] as [string, string])] as Array<[string, string]>)
          .filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-gray-600 first-letter:uppercase">{k}</dt><dd className="font-medium text-right whitespace-pre-line break-words max-w-[70%]">{v}</dd></div>)}</dl>
        {l.email && <div className="mt-3"><LeadEmailBox to={l.email} send={emailLead.bind(null, l.id)} /></div>}
        {l.booking_id && <p className="mt-3 text-sm"><Link href={`/staff/requests/${l.booking_id}`} className="underline">Open stay request {l.booking_number}</Link></p>}
        {l.phone && <form action={leadCall} className="mt-3"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} /><button className={btn} data-testid="call-shared-line">Call on the shared line</button></form>}
      </Card>
      <Card title="Work it">
        <form action={leadAssign} className="flex flex-wrap items-end gap-2 mb-4"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} />
          <label className="text-xs flex-1 min-w-[12rem]">Owner<select name="staff_id" defaultValue={l.owner_id ?? staff.id} className={input}>{l.staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({words(s.role)})</option>)}</select></label>
          <button className={btn}>{l.owner_id ? 'Change owner' : 'Take or assign'}</button></form>
        <form action={leadStatus} className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} />
          <label className="text-xs">Status<select name="status" defaultValue={l.status} className={input}>{STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}</select></label>
          <label className="text-xs flex-1 min-w-[12rem]">Next step<input name="next_step" defaultValue={l.next_step ?? ''} maxLength={200} className={input} /></label>
          <button className={btn2}>Save</button></form>
      </Card>
    </div>
    <Card title="Notes">
      {l.notes.length > 0 && <ul className="divide-y divide-gray-100 mb-3 text-sm">{l.notes.map((n) => <li key={n.at} className="py-2"><p className="whitespace-pre-line">{n.body}</p><p className="text-xs text-gray-500">{n.author ?? 'Staff'}, {when(n.at)}{n.via === 'hub' ? ', from the hub' : ''}</p></li>)}</ul>}
      <form action={leadNote} className="grid gap-2 max-w-2xl"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm font-medium" htmlFor="note">Add a note (calls, what was agreed)</label><textarea id="note" name="text" rows={2} required maxLength={2000} className={input} /><div><button className={btn2}>Save note</button></div></form>
    </Card>
  </>);
}
