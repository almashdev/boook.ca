import { redirect } from 'next/navigation';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, when } from '@/features/portal/ui';
import { AUDIENCES, countWords, doneWords, KIND_WORD, LEAD, START, STATUS_WORD, SWITCHES, type Campaign, type Campaigns, type Count, type Switch } from '@/lib/campaigns';
import { campaignApprove, campaignRemove, campaignSave, campaignStop, sendSwitch } from '@/server/actions/backoffice';
import { campaignMail } from '@/server/campaigns';
import { unsubscribeUrl } from '@/server/mail';
import { door, requireStaff } from '@/server/session';

const back = '/staff/campaigns', UUID = /^[0-9a-f-]{36}$/;
const Hidden = ({ at, ...v }: Record<string, string>) => <><input type="hidden" name="back" value={at ?? back} />{Object.entries(v).map(([k, x]) => <input key={k} type="hidden" name={k} value={x} />)}</>;
function Words({ id, kind, v, at, counts }: { id?: string; kind: 'campaign' | 'newsletter' | 'win_back'; v: { subject: string; heading: string; body: string; button_label: string | null; button_path: string | null; audience: string }; at: string; counts: Campaigns['counts'] }) {
  return (<form action={campaignSave} className="grid sm:grid-cols-2 gap-3"><Hidden at={at} kind={kind} {...(id ? { id } : {})} />
    {kind === 'win_back' ? <p className="text-sm sm:col-span-2">To guests we have not seen for a while ({counts.quiet?.people ?? 0} now). One a year to a person.</p>
      : <label className="text-sm sm:col-span-2">Who gets it<select name="audience" defaultValue={v.audience} className={input}>{AUDIENCES.map(([k, w]) => <option key={k} value={k}>{w} ({counts[k]?.people ?? 0})</option>)}</select></label>}
    <label className="text-sm">Subject<input name="subject" required minLength={3} maxLength={90} defaultValue={v.subject} className={input} /></label>
    <label className="text-sm">Heading<input name="heading" required minLength={3} maxLength={90} defaultValue={v.heading} className={input} /></label>
    <label className="text-sm sm:col-span-2">Text (an empty line starts a new paragraph)<textarea name="body" required minLength={10} maxLength={4000} rows={6} defaultValue={v.body} className={input} /></label>
    <label className="text-sm">Button (optional)<input name="button_label" maxLength={40} defaultValue={v.button_label ?? ''} className={input} /></label>
    <label className="text-sm">Page it opens<input name="button_path" maxLength={290} defaultValue={v.button_path ?? ''} placeholder="/book" className={input} /></label>
    <div className="sm:col-span-2"><button className={btn2}>Save and look at it</button></div></form>);
}
// Email campaigns (0285): Sales and Admins write, everybody here sees the exact email and the count, and an Admin approves each one. Under it, for an
// Admin, the emails that go out by themselves (0286): all start switched off, each with how many people it is for.
export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; show?: string; write?: string }> }) {
  const staff = await requireStaff(back);
  if (!['admin', 'sales'].includes(staff.role)) redirect('/staff');
  const sp = await searchParams, show = UUID.test(sp.show ?? '') ? sp.show! : null;
  const [d, one, switches] = await Promise.all([door<Campaigns>(staff, 'staff_read', 'campaigns'), show ? door<Campaign & Count>(staff, 'staff_read', 'campaign', { id: show }).catch(() => null) : null, staff.role === 'admin' ? door<Switch[]>(staff, 'staff_read', 'send_switches') : []]);
  const look = one ? await campaignMail({ ...one, address: one.address ?? 'our mailing address' }, 'Alex', unsubscribeUrl('preview@example.test')) : null, at = `${back}?show=${show}`;
  const kinds = ['campaign', 'newsletter', 'win_back'] as const;
  return (<>
    <Head title="Email campaigns" lead={LEAD} />
    <Flash sp={sp} />
    {d.block && <Card title="Nothing can go out yet" warn><p className="text-sm">{d.block}</p></Card>}
    {show && !one && <Empty>That email is no longer here.</Empty>}
    {one && look && <Card title={`${KIND_WORD[one.kind]}: ${one.subject}`}>
      <p className="text-sm mb-3"><Badge tone={one.status === 'draft' ? 'gold' : 'dark'}>{STATUS_WORD[one.status]}</Badge> {one.status === 'draft' ? countWords(one, d.gap_days) : 'This is what was approved.'} {AUDIENCES.find(([k]) => k === one.audience)?.[1]}.</p>
      <iframe title="The email" sandbox="" srcDoc={look.html} className="w-full h-[28rem] border border-[var(--line)] bg-white" />
      {one.status === 'draft' && <><div className="flex flex-wrap gap-2 my-3">
        {staff.role === 'admin' && d.on && !d.block && one.people > 0 && <form action={campaignApprove}><Hidden at={at} id={one.id} version={String(one.version)} people={String(one.people)} /><button className={btn}>Approve and send to {one.people} {one.people === 1 ? 'person' : 'people'}</button></form>}
        <form action={campaignRemove}><Hidden id={one.id} /><button className={btn2}>Remove the draft</button></form></div>
        {staff.role !== 'admin' && <p className="text-sm">An Admin approves it on this page.</p>}
        {staff.role === 'admin' && !d.on && <p className="text-sm">Email campaigns are off. Switch them on below, then approve this one.</p>}
        {one.kind !== 'new_places' && <details className="mt-2"><summary className="text-sm underline cursor-pointer min-h-11 content-center">Change the words</summary><Words id={one.id} kind={one.kind} v={one} at={at} counts={d.counts} /></details>}</>}</Card>}
    <Card title="Write one">{kinds.map((k) => <details key={k} className="border-b border-[var(--line)] last:border-0 py-1"><summary className="font-semibold cursor-pointer min-h-11 content-center">{KIND_WORD[k]}</summary><Words kind={k} v={START[k]} at={back} counts={d.counts} /></details>)}
      <p className="text-sm mt-3">At most {d.daily} emails a day, and {d.gap_days} days between two to one person. Every email has a link to unsubscribe.</p></Card>
    <Card title="Written and sent">{d.rows.length === 0 ? <Empty>No email yet.</Empty> : <ul className="divide-y divide-[var(--line)]">{d.rows.map((r) => <li key={r.id} data-row={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="text-sm min-w-0"><p className="flex flex-wrap items-center gap-2"><strong className="break-words">{r.subject}</strong><Badge tone={r.status === 'draft' ? 'gold' : r.status === 'stopped' ? 'warn' : 'dark'}>{STATUS_WORD[r.status]}</Badge></p>
        <p>{KIND_WORD[r.kind]}{r.by ? `, by ${r.by}` : ''}, {when(r.created_at)}{r.approved_by ? `. Approved by ${r.approved_by}` : ''}</p>{r.status !== 'draft' && <p>{doneWords(r)}</p>}</div>
      <div className="flex flex-wrap gap-2"><a href={`${back}?show=${r.id}`} className={btn2}>Look at it</a>{staff.role === 'admin' && r.status === 'sending' && <form action={campaignStop}><Hidden id={r.id} /><button className={btn2}>Stop it</button></form>}</div></li>)}</ul>}</Card>
    {switches.length > 0 && <Card title="Emails that go out by themselves"><ul className="divide-y divide-[var(--line)]">{switches.map((s) => { const w = SWITCHES[s.key]; return w && <li key={s.key} className="py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="text-sm min-w-0 max-w-2xl"><p className="flex flex-wrap items-center gap-2"><strong>{w.title}</strong><Badge tone={s.on ? 'dark' : 'plain'}>{s.on ? 'on' : 'off'}</Badge></p><p>{w.what}</p><p>{w.who(s)}</p></div>
      <form action={sendSwitch}><Hidden /><input type="hidden" name="key" value={s.key} /><input type="hidden" name="on" value={String(!s.on)} /><button className={s.on ? btn2 : btn}>{s.on ? 'Switch it off' : 'Switch it on'}</button></form></li>; })}</ul>
      <p className="text-sm mt-3">Hours, days and limits are in <a href="/admin/settings" className="underline">Settings</a>, Emails, texts and alerts.</p></Card>}
  </>);
}
