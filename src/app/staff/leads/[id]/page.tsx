import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, statusTone, when, words } from '@/features/portal/ui';
import { addLeadAddress, emailLead, leadAssign, leadCall, leadGiveBack, leadMeeting, leadNote, leadOutcome, leadStatus, leadTake } from '@/server/actions/staff';
import { PersonOnly } from '@/features/portal/PersonOnly';
import { phoneWords } from '@/lib/phone';
import { inboxHas } from '@/server/inbox';
import { door, requireStaff } from '@/server/session';
import { AGAIN, heldLine, HOWS, nextLine, RESULTS } from '@almash/kit/leads';
import { LOST, lostWord } from '@/lib/lost-words';
import { CALL_FIRST, LEAD_FORM_NAMES, leadDetail, leadFrom, OPENS } from '@/features/leads/words';
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box';
import '@almash/kit/ui/lead-email.css';
import { callTime, callWhen } from '@/lib/call-times';

type Lead = { id: string; created_at: string; name: string | null; email: string | null; phone: string | null; message: string | null; source: string; form: string; claim_until: string | null; follow_up_at: string | null; lost_why: string | null; merged_into: string | null; me: string; person_only: boolean; typed: Array<{ form: string; about: string | null; at: string; sent: boolean; asked_at: string | null }>; status: string; owner_id: string | null; owner: string | null; role_hint: string | null; market: string | null;
  detail: Record<string, unknown>; booking_id: string | null; booking_number: string | null; next_step: string | null; path: string | null; held_by_name: string | null; heat: { score: number; why: string[] };
  opens_at: string | null; call_first: boolean; calls_on: boolean; meeting: { status: string; slot_at: string; minutes: number; cancelled_by: string | null } | null;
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
  const talk = await inboxHas(staff, `lead:${l.id}`);
  const back = `/staff/leads/${l.id}`, works = ['admin', 'sales', 'guest_support'].includes(staff.role), open = !['spam', 'merged'].includes(l.status), next = nextLine(l), booked = l.meeting?.status === 'booked' && new Date(l.meeting.slot_at).getTime() > new Date().getTime();
  const hidden = <><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} /></>;
  return (<>
    <Head title={l.name ?? 'No name yet'} lead={`${leadFrom(l)}, ${when(l.created_at)}`}><Badge tone={statusTone(l.status)}>{l.status}</Badge></Head>
    <Flash sp={await searchParams} />
    {l.heat.why.length > 0 && <p className="mb-4 text-sm"><Badge tone={l.heat.score >= 60 ? 'gold' : 'plain'}>Heat {l.heat.score}</Badge> {l.heat.why.join(', ')}.</p>}
    {l.opens_at && <Card warn><p className="text-sm">{OPENS(callTime(l.opens_at))}</p></Card>}
    {!hold.held && <Card warn><p className="text-sm"><strong>{hold.held_by ?? 'A colleague'} has this lead open now.</strong> Check with them before you call or write.</p></Card>}
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title="The person">
        <dl className="text-sm divide-y divide-gray-100">{([['Email', l.email ?? ''], ['Phone', phoneWords(l.phone)], ['They are', words(l.role_hint)], ['City or market', l.market ?? ''], [l.source === 'unfinished_form' ? 'They were on' : 'Sent from', l.path ?? ''], ['Message', l.message ?? ''],
          ...leadDetail(l.detail, words, when)] as Array<[string, string]>)
          .filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-gray-600 first-letter:uppercase">{k}</dt><dd className="font-medium text-right whitespace-pre-line break-words max-w-[70%]">{v}</dd></div>)}</dl>
        {l.call_first && l.email ? <p className="mt-3 text-sm border-l-4 border-[var(--accent)] pl-3" data-testid="call-first">{CALL_FIRST}</p> : (l.email || works) && !l.opens_at && <div className="mt-3"><LeadEmailBox to={l.email} add={addLeadAddress.bind(null, l.id)} send={emailLead.bind(null, l.id)} /></div>}
        {l.typed.length > 0 && <div className="mt-4 text-sm" data-testid="typed"><h3 className="font-semibold mb-1">What they did on the site</h3><ul className="grid gap-1">{l.typed.map((t) => <li key={t.at + t.form}>{t.form === 'photo_box' ? 'Left a number to see the photos' : `${LEAD_FORM_NAMES[t.form] ?? t.form}: ${t.sent ? 'typed and sent' : 'typed, not sent'}`}{t.about ? <> on <a href={t.about} className="underline">{t.about}</a></> : ''}, {when(t.at)}{t.asked_at ? `; we emailed them once to finish it, ${when(t.asked_at)}` : ''}</li>)}</ul></div>}
        {talk && <p className="mt-3 text-sm"><Link href={`/staff/inbox?c=lead:${l.id}`} className="underline">Open the conversation</Link></p>}
        {l.merged_into && <p className="mt-3 text-sm"><Link href={`/staff/leads/${l.merged_into}`} className="underline">Open the lead this one was joined to</Link></p>}
        {l.booking_id && <p className="mt-3 text-sm"><Link href={`/staff/requests/${l.booking_id}`} className="underline">Open stay request {l.booking_number}</Link></p>}
        {!l.booking_id && works && open && <p className="mt-3 text-sm"><Link href={`/staff/requests/new?lead=${l.id}`} className="underline">Make a stay request from this lead</Link></p>}
        {works && <PersonOnly id={l.id} back={back} on={l.person_only} />}
        {l.phone && <form action={leadCall} className="mt-3"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} /><button className={btn} data-testid="call-shared-line">Call on the shared line</button></form>}
      </Card>
      <Card title="Work it">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-sm" data-testid="held"><p><strong>{l.owner_id ? heldLine(l) : 'Available'}</strong>{next && <span className="block text-[var(--text-2)]">{next}</span>}{l.status === 'lost' && l.lost_why && <span className="block text-[var(--text-2)]">Lost: {lostWord(l.lost_why).toLowerCase()}</span>}</p>
          {works && open && !l.opens_at && (!l.owner_id ? <form action={leadTake}>{hidden}<button className={btn}>Take this lead</button></form> : l.owner_id === l.me ? <form action={leadGiveBack}>{hidden}<button className={btn2}>Give it back</button></form> : null)}</div>
        {works && booked && <div className="mb-5 pb-5 border-b border-gray-100 text-sm grid gap-2" data-testid="meeting"><p><strong>A call is booked</strong><span className="block">{callWhen(l.meeting!.slot_at)}, about {l.meeting!.minutes} minutes</span></p>
          <form action={leadMeeting} className="flex flex-wrap items-end gap-2">{hidden}<input type="hidden" name="act" value="cancel" /><label className="text-xs flex-1 min-w-[12rem]">A word to them (optional)<input name="note" maxLength={300} className={input} /></label><button className={btn2}>Cancel the call</button></form></div>}
        {works && open && !booked && l.calls_on && l.email && !l.call_first && !l.opens_at && <form action={leadMeeting} className="mb-5 pb-5 border-b border-gray-100">{hidden}<input type="hidden" name="act" value="link" /><button className={btn2}>Email a link to pick a time for a call</button></form>}
        {works && open && !l.opens_at && <form action={leadOutcome} className="grid sm:grid-cols-2 gap-3 mb-5 pb-5 border-b border-gray-100" data-testid="outcome">{hidden}
          <label className="text-xs">How you contacted them<select name="how" required defaultValue="" className={input}><option value="" disabled>Pick one</option>{HOWS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label className="text-xs">What came of it<select name="result" required defaultValue="" className={input}><option value="" disabled>Pick one</option>{RESULTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label className="text-xs">Try again<select name="again" className={input}>{AGAIN.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label className="text-xs">If lost, why<select name="lost_why" className={input}><option value="">Not lost</option>{LOST.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label className="text-xs sm:col-span-2">Note (optional)<input name="note" maxLength={1500} className={input} /></label>
          <div><button className={btn}>Save what happened</button></div></form>}
        {works && <form action={leadAssign} className="flex flex-wrap items-end gap-2 mb-4"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} />
          <label className="text-xs flex-1 min-w-[12rem]">Owner<select key={l.owner_id} name="staff_id" defaultValue={l.owner_id ?? staff.id} className={input}>{l.owner_id && !l.staff.some((s) => s.id === l.owner_id) && <option value={l.owner_id}>{l.held_by_name ?? 'Not active any more'}</option>}{l.staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({words(s.role)})</option>)}</select></label>
          <button className={btn}>{l.owner_id ? 'Change owner' : 'Assign'}</button></form>}
        {works && <form action={leadStatus} className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} />
          <label className="text-xs">Status<select name="status" defaultValue={l.status} className={input}>{STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}</select></label>
          <label className="text-xs flex-1 min-w-[12rem]">Next step<input name="next_step" defaultValue={l.next_step ?? ''} maxLength={200} className={input} /></label>
          <button className={btn2}>Save</button></form>}
      </Card>
    </div>
    <Card title="Notes">
      {l.notes.length > 0 && <ul className="divide-y divide-gray-100 mb-3 text-sm">{l.notes.map((n) => <li key={n.at} className="py-2"><p className="whitespace-pre-line">{n.body}</p><p className="text-xs text-gray-500">{n.author ?? (n.via === 'system' ? 'By itself' : 'Staff')}, {when(n.at)}{n.via === 'hub' ? ', from the hub' : ''}</p></li>)}</ul>}
      {works && <form action={leadNote} className="grid gap-2 max-w-2xl"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm font-medium" htmlFor="note">Add a note (calls, what was agreed)</label><textarea id="note" name="text" rows={2} required maxLength={2000} className={input} /><div><button className={btn2}>Save note</button></div></form>}
    </Card>
  </>);
}
