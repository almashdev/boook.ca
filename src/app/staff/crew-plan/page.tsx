import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, btn2, Card, Empty, Flash, Head, input, when, Rows } from '@/features/portal/ui';
import { basisWords, dayName, firstWords, hours, type CrewPlan } from '@/lib/crew-plan';
import { crewFirst, turnoverAssign } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

// The turnover plan (0149): each coming day, its places, the time between check-out and check-in, how long the work takes by past
// jobs, and how much each person carries.
export default async function CrewPlanPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; days?: string }> }) {
  const staff = await requireStaff('/staff/crew-plan');
  if (!['admin', 'operations', 'guest_support', 'crew'].includes(staff.role)) redirect('/staff');
  const sp = await searchParams, n = sp.days === '14' ? 14 : 7;
  const d = await door<CrewPlan>(staff, 'staff_read', 'crew_plan', { days: n });
  const back = `/staff/crew-plan${n === 14 ? '?days=14' : ''}`, busy = d.days.filter((x) => x.jobs.length > 0);
  return (<>
    <Head title="Crew plan" lead="Turnovers by day, how long each one takes and who has them.">{[7, 14].map((x) => <Link key={x} href={`/staff/crew-plan${x === 14 ? '?days=14' : ''}`} aria-current={n === x ? 'page' : undefined} className={`px-3 py-1.5 text-sm border ${n === x ? 'bg-[var(--black)] text-[var(--white)] border-[var(--black)]' : 'bg-[var(--bg)] border-[var(--grey-300)]'}`}>{x} days</Link>)}</Head>
    <Flash sp={sp} />
    {staff.role !== 'crew' && <Card title="First choice"><p className="text-sm">{firstWords(d.first)}</p>{staff.role === 'admin' && <form action={crewFirst} className="flex flex-wrap items-end gap-2 mt-3"><input type="hidden" name="back" value={back} /><label className="text-xs">Who gets new turnovers first<select name="staff_id" defaultValue={d.first?.id ?? ''} className={input}><option value="">Nobody</option>{d.first && !d.first.ok && <option value={d.first.id} disabled>{d.first.name}</option>}{d.crew.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className={btn2}>Save the first choice</button></form>}</Card>}
    {busy.length === 0 && <Empty>No turnover in the next {n} days.</Empty>}
    {busy.map((x) => (<Card key={x.day} title={dayName(x.day, d.today)}>
      {staff.role !== 'crew' && <p className="flex flex-wrap gap-2 mb-4 text-sm">{x.load.map((l) => <Badge key={l.name} tone={l.over ? 'warn' : l.name === 'Nobody yet' ? 'gold' : 'plain'}>{l.name}: {l.jobs} {l.jobs === 1 ? 'place' : 'places'}, {hours(l.minutes)}{l.over ? `, over ${hours(d.cap)}` : ''}</Badge>)}</p>}
      <Rows id="crew-plan" className="grid gap-4">{x.jobs.map((j) => (<li key={j.id} className="border-t border-[var(--line)] pt-3 grid md:grid-cols-[1fr_auto] gap-3">
        <div><p className="flex flex-wrap items-center gap-2"><Link href={`/staff/turnovers/${j.id}`} className="underline font-semibold">{j.listing}</Link>{j.same_day && <Badge tone="gold">Next guests the same day</Badge>}{j.late && <Badge tone="warn">Late</Badge>}{j.tight && <Badge tone="warn">Little time</Badge>}{j.status === 'started' && <Badge tone="dark">Started</Badge>}</p>
          <p className="text-sm mt-1">{j.location}, after {j.number}. Check-out {when(j.out_at)}<br />Ready by {when(j.due_at)}</p><p className="text-sm text-[var(--text-2)]">About {hours(j.minutes)} ({basisWords(j)}).</p>{!d.may_assign && <p className="text-sm">{j.assignee ?? 'Nobody yet'}</p>}</div>
        {d.may_assign && <form action={turnoverAssign} className="flex items-end gap-2"><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={j.id} /><label className="text-xs grow">Crew<select name="staff_id" defaultValue={j.assignee_id ?? ''} className={input}><option value="">Nobody yet</option>{d.crew.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className={btn2}>Give</button></form>}
      </li>))}</Rows></Card>))}
  </>);
}
