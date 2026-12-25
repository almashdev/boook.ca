import Link from 'next/link';
import { Badge, btn2, Card, Empty, Flash, Head, input, when } from '@/features/portal/ui';
import { checkinSettings } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';
import { day } from '@/lib/dates';

type Visit = { id: string; seq: number; due_on: string; status: string; bucket: 'booked' | 'due' | 'overdue' | 'done'; slot_at: string | null; picked_by: string | null; done_at: string | null; damage_found: boolean | null;
  number: string; listing: string; location: string; guest: string | null };
type Queue = { settings: { enabled: boolean; min_nights: number; interval_days: number; lead_days: number; day_start: number; day_end: number; photo_min: number; checklist: string[] }; visits: Visit[] };
const TONE = { booked: 'gold', due: 'plain', overdue: 'warn', done: 'dark' } as const;
const TITLE = { booked: 'Booked', due: 'Waiting for a time', overdue: 'Overdue', done: 'Done in the last 30 days' } as const;

// Monthly check-in visits (0055): a stay of 28 nights or more gets a short visit about every 30 days. The guest picks a
// time on their stay page; here Operations (and the crew) see what is booked, what waits for a time and what is late.
export default async function CheckinsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/checkins');
  const [sp, q] = await Promise.all([searchParams, door<Queue>(staff, 'staff_read', 'checkin_queue')]);
  const groups = (['booked', 'overdue', 'due', 'done'] as const).map((b) => [b, q.visits.filter((v) => v.bucket === b)] as const);
  return (<>
    <Head title="Check-ins" lead={`Long stays get a short visit every ${q.settings.interval_days} days: the condition, damage and anything to fix. Guests are asked, never charged.`} />
    <Flash sp={sp} />
    {!q.settings.enabled && <Card warn><p className="text-sm">Check-in visits are switched off. An Admin turns them on below.</p></Card>}
    {q.visits.length === 0 ? <Empty>No check-in visit in the next week. They appear five days before each is due.</Empty> : groups.filter(([, l]) => l.length).map(([b, list]) => (
      <Card key={b} title={`${TITLE[b]} (${list.length})`}>
        <ul className="divide-y divide-[var(--line)]">{list.map((v) => <li key={v.id} className="py-2 flex flex-wrap justify-between gap-2">
          <span className="min-w-0 break-words"><Link className="underline font-medium" href={`/staff/checkins/${v.id}`}>{v.listing}</Link> <span className="text-sm text-[var(--text-2)]">{v.location}, stay {v.number}{v.guest ? `, ${v.guest}` : ''}, visit {v.seq}</span></span>
          <span className="text-sm flex gap-2 items-center"><Badge tone={TONE[v.bucket]}>{b === 'booked' ? when(v.slot_at) : b === 'done' ? when(v.done_at) : `due ${day(v.due_on)}`}</Badge>{v.damage_found && <Badge tone="warn">damage</Badge>}</span></li>)}</ul>
      </Card>))}
    {staff.role === 'admin' && <Card title="Settings (Admin)">
      <form action={checkinSettings} className="grid gap-2 sm:grid-cols-3"><input type="hidden" name="back" value="/staff/checkins" />
        <label className="text-sm flex items-center gap-2 sm:col-span-3"><input type="checkbox" role="switch" className="switch" name="enabled" defaultChecked={q.settings.enabled} /> Check-in visits are on</label>
        <label className="text-sm">Nights a stay needs<input name="min_nights" type="number" inputMode="numeric" min={7} max={365} defaultValue={q.settings.min_nights} className={input} /></label>
        <label className="text-sm">Days between visits<input name="interval_days" type="number" inputMode="numeric" min={7} max={120} defaultValue={q.settings.interval_days} className={input} /></label>
        <label className="text-sm">Reminder days ahead<input name="lead_days" type="number" inputMode="numeric" min={1} max={30} defaultValue={q.settings.lead_days} className={input} /></label>
        <label className="text-sm">First visit hour<input name="day_start" type="number" inputMode="numeric" min={6} max={20} defaultValue={q.settings.day_start} className={input} /></label>
        <label className="text-sm">Last visit hour<input name="day_end" type="number" inputMode="numeric" min={8} max={22} defaultValue={q.settings.day_end} className={input} /></label>
        <label className="text-sm">Photos needed<input name="photo_min" type="number" inputMode="numeric" min={0} max={12} defaultValue={q.settings.photo_min} className={input} /></label>
        <label className="text-sm sm:col-span-3">Checklist, one line each<textarea name="checklist" rows={6} defaultValue={q.settings.checklist.join('\n')} className={input} /></label>
        <div><button className={btn2}>Save the settings</button></div></form></Card>}
  </>);
}
