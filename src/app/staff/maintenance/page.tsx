import Link from 'next/link';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Rows } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { maintAdd, maintDone, maintUpdate } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';
import { day } from '@/lib/dates';

type Row = { id: string; listing_id: string; listing: string; title: string; detail: string | null; kind: string; priority: string; status: string; due_on: string | null; every_days: number | null; issue_id: string | null;
  turnover_id: string | null; cost_cents: number | null; done_at: string | null; done_note: string | null; by: string | null; done_by: string | null; overdue: boolean };
type Data = { rows: Row[]; listings: Array<{ id: string; title: string; owned: boolean }> };
// Repairs and regular checks per property. A To do comes before each date; the cost becomes an expense, charged to the
// owner when the place has one; a regular check comes back by itself.
export default async function Maintenance({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; id?: string; listing?: string }> }) {
  const staff = await requireStaff('/staff/maintenance');
  const sp = await searchParams;
  const d = await door<Data>(staff, 'staff_read', 'maintenance', { listing_id: sp.listing && /^[0-9a-f-]{36}$/.test(sp.listing) ? sp.listing : '' });
  const ops = staff.role === 'operations' || staff.role === 'admin';
  const open = d.rows.filter((r) => r.status === 'open' || r.status === 'scheduled'), closed = d.rows.filter((r) => r.status === 'done' || r.status === 'cancelled');
  const back = '/staff/maintenance';
  return (<>
    <Head title="Maintenance" lead="Repairs and regular checks for every property." />
    <Flash sp={sp} />
    <Card title="Add a job">
      <form action={maintAdd} className="grid sm:grid-cols-3 gap-2 items-end"><input type="hidden" name="back" value={back} />
        <label className="text-sm">Property<select name="listing_id" required className={input}><option value="">Pick a property</option>{d.listings.map((l) => <option key={l.id} value={l.id}>{l.title}{l.owned ? '' : ' (BOOOK)'}</option>)}</select></label>
        <label className="text-sm sm:col-span-2">What needs doing<input name="title" required minLength={3} maxLength={160} className={input} /></label>
        <label className="text-sm">Kind<select name="kind" className={input}><option value="repair">Repair</option><option value="check">Regular check</option></select></label>
        <label className="text-sm">How urgent<select name="priority" defaultValue="normal" className={input}><option value="urgent">Urgent</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
        <label className="text-sm">Due on<input name="due_on" type="date" className={input} /></label>
        <label className="text-sm">A regular check comes back every (days)<input name="every_days" type="number" inputMode="decimal" min={7} max={730} className={input} /></label>
        <label className="text-sm sm:col-span-2">Details (optional)<input name="detail" maxLength={1000} className={input} /></label>
        <div><button className={btn}>Add the job</button></div></form>
      <p className="text-xs text-[var(--text-2)] mt-2">A repair at an owner&apos;s property is told to the owner. Urgent jobs give Operations a To do today.</p></Card>
    <Card title={`To do (${open.length})`}>{open.length === 0 ? <Empty>Nothing waiting.</Empty> : <Rows id="maintenance" className="divide-y divide-[var(--line)]">{open.map((r) => (
      <li key={r.id} id={r.id} className={`py-3 ${sp.id === r.id ? 'bg-[var(--grey-50)]' : ''}`}>
        <p className="text-sm"><strong>{r.title}</strong>, {r.listing} {r.priority === 'urgent' && <Badge tone="warn">urgent</Badge>} {r.overdue && <Badge tone="warn">overdue</Badge>} <Badge>{r.status}</Badge></p>
        <p className="text-xs text-[var(--text-2)]">{r.kind === 'check' ? `Regular check${r.every_days ? `, every ${r.every_days} days` : ''}` : 'Repair'}{r.due_on ? `, due ${day(r.due_on)}` : ''}{r.by ? `, added by ${r.by}` : ''}
          {r.issue_id && <> , from a <Link href={`/staff/issues/${r.issue_id}`} className="underline">guest&apos;s report</Link></>}{r.turnover_id && <> , from a <Link href={`/staff/turnovers/${r.turnover_id}`} className="underline">turnover</Link></>}</p>
        {r.detail && <p className="text-sm mt-1">{r.detail}</p>}
        {ops && <p><Link href={`/staff/supplier-prices?repair=${r.id}`} className="text-sm underline inline-flex min-h-11 items-center">Compare prices for this job</Link></p>}
        {ops && <div className="grid md:grid-cols-2 gap-3 mt-2">
          <form action={maintUpdate} className="flex flex-wrap gap-2 items-end content-start"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
            <label className="text-sm">Date<input name="due_on" type="date" defaultValue={r.due_on ?? ''} className={input} /></label>
            <button name="status" value="scheduled" className={btn2}>Booked for this date</button><button name="status" value="cancelled" className={btn2}>Not needed</button></form>
          <form action={maintDone} className="grid gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
            <label className="text-sm">What was done<input name="note" required minLength={3} maxLength={1000} className={input} /></label>
            <label className="text-sm">Cost ($, optional)<input name="cost" type="number" inputMode="decimal" min="0.01" step="0.01" className={input} /></label>
            <label className="text-sm flex items-center gap-2"><input type="checkbox" role="switch" className="switch" name="charge_owner" defaultChecked /> Charge the cost to the owner (when the place has one)</label>
            <div><button className={btn}>Mark done</button></div></form></div>}</li>))}</Rows>}</Card>
    {closed.length > 0 && <Card title="Done in the last 60 days"><Rows id="maintenance-done" className="divide-y divide-[var(--line)] text-sm">{closed.map((r) => <li key={r.id} className="py-2">
      <strong>{r.title}</strong>, {r.listing}: {r.status === 'cancelled' ? 'not needed' : `${r.done_note ?? 'done'}${r.cost_cents ? `, ${dollars(r.cost_cents, true)}` : ''}${r.done_by ? `, ${r.done_by}` : ''}`}</li>)}</Rows></Card>}
  </>);
}
