import { btn, btn2, Card, Empty, Flash, Head, input, when } from '@/features/portal/ui';
import { invitesWords, MEETINGS_LEAD, withWords, type Meeting, type Meetings } from '@/lib/meetings';
import { meetingCancel, meetingSave } from '@/server/actions/backoffice';
import { door, requireStaff } from '@/server/session';

const back = '/staff/meetings';
function Fields({ m, d }: { m?: Meeting; d: Meetings }) {
  const of = new Set(m ? m.people.map((p) => p.id) : [d.me]);
  return (<form action={meetingSave} className="grid grid-cols-1 sm:grid-cols-3 gap-3"><input type="hidden" name="back" value={back} />{m && <input type="hidden" name="id" value={m.id} />}
    <label className="text-sm sm:col-span-3">What it is about<input name="title" required minLength={3} maxLength={100} defaultValue={m?.title} className={input} /></label>
    <label className="text-sm">Day<input name="day" type="date" required defaultValue={m?.day} className={input} /></label>
    <label className="text-sm">Time<input name="time" type="time" required defaultValue={m?.time} className={input} /></label>
    <label className="text-sm">Minutes<input name="minutes" type="number" inputMode="numeric" min={5} max={600} required defaultValue={m?.minutes ?? 30} className={input} /></label>
    <label className="text-sm sm:col-span-3">Place or link (optional)<input name="place" maxLength={300} defaultValue={m?.place ?? ''} className={input} /></label>
    <label className="text-sm sm:col-span-3">Note (optional)<textarea name="note" rows={2} maxLength={1000} defaultValue={m?.note ?? ''} className={input} /></label>
    <fieldset className="text-sm sm:col-span-3"><legend className="mb-1">Who comes</legend><div className="flex flex-wrap gap-x-5">{d.people.map((p) => <label key={p.id} className="flex items-center gap-2 min-h-11"><input type="checkbox" name="people" value={p.id} defaultChecked={of.has(p.id)} /> {p.name}</label>)}</div></fieldset>
    <div className="sm:col-span-3"><button className={m ? btn2 : btn}>{m ? 'Save the change' : 'Add the meeting'}</button></div></form>);
}
// Staff meetings (0286): made here, on My day of everyone in them, and in their calendars by email while invites are on.
export default async function MeetingsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff(back);
  const [sp, d] = await Promise.all([searchParams, door<Meetings>(staff, 'staff_read', 'meetings')]);
  return (<>
    <Head title="Meetings" lead={MEETINGS_LEAD} />
    <Flash sp={sp} />
    <p className="text-sm mb-4">{invitesWords(d.invites_on)}</p>
    {d.rows.length === 0 ? <Empty>No meeting is planned.</Empty> : d.rows.map((m) => <div key={m.id} data-row={m.id}><Card title={m.title}>
      <p className="text-sm">{when(m.starts_at)}, {withWords(m)}</p>{m.place && <p className="text-sm break-words">{/^https:\/\/\S+$/.test(m.place) ? <a href={m.place} target="_blank" rel="noopener noreferrer" className="underline">{m.place}</a> : m.place}</p>}{m.note && <p className="text-sm whitespace-pre-line mt-1">{m.note}</p>}
      {m.mine && d.may_add && <details className="mt-2"><summary className="text-sm underline cursor-pointer min-h-11 content-center">Change or cancel</summary><Fields m={m} d={d} /><form action={meetingCancel} className="mt-3"><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={m.id} /><button className={btn2}>Cancel the meeting</button></form></details>}</Card></div>)}
    {d.may_add && <Card title="Plan a meeting"><Fields d={d} /></Card>}
  </>);
}
