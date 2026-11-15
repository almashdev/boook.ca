import { redirect } from 'next/navigation';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Table, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { commissionApprove, commissionPay } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Row = { id: string; staff_id: string; staff: string; number: string; listing: string; check_out: string; kind: string; nights: number; base_cents: number; bps: number; amount_cents: number; status: string; paid_method: string | null; paid_ref: string | null };
type Person = { staff_id: string; name: string; nights: number | null; accrued: number | null; approved: number | null; paid: number | null };
type Data = { month: string; ended: boolean; rows: Row[]; people: Person[] };

// Finance and Admin: one month of Sales commissions. An Admin approves a month once it has ended; Finance records a
// payment made outside the pay run. Everything else is on the pay run.
export default async function Commissions({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; month?: string }> }) {
  const staff = await requireStaff('/staff/commissions');
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff');
  const sp = await searchParams;
  const month = sp.month && /^\d{4}-\d{2}(-\d{2})?$/.test(sp.month) ? sp.month.slice(0, 7) + '-01' : '';
  const d = await door<Data>(staff, 'staff_read', 'commissions', { month });
  const back = `/staff/commissions?month=${d.month}`;
  const prev = new Date(`${d.month}T12:00:00Z`); prev.setUTCMonth(prev.getUTCMonth() - 1);
  const next = new Date(`${d.month}T12:00:00Z`); next.setUTCMonth(next.getUTCMonth() + 1);
  const approved = d.rows.filter((r) => r.status === 'approved');
  return (<>
    <Head title="Commissions" lead="Sales earn on the nights of completed stays paid in full, by the month's tier. Support, operations, finance and crews are thanked in Helped instead." />
    <Flash sp={sp} />
    <p className="text-sm mb-3"><a className="underline" href={`/staff/commissions?month=${prev.toISOString().slice(0, 10)}`}>Earlier month</a> · <strong>{d.month.slice(0, 7)}</strong> · <a className="underline" href={`/staff/commissions?month=${next.toISOString().slice(0, 10)}`}>Later month</a></p>
    <Card title="By person">{d.people.length === 0 ? <Empty>No commission in this month.</Empty> : (
      <Table head={['Person', 'Nights', 'Counting', 'Approved', 'Paid', '']}>{d.people.map((p) => <tr key={p.staff_id} className="border-b border-[var(--line)]">
        <td className="p-3">{p.name}</td><td className="p-3">{p.nights ?? 0}</td><td className="p-3">{dollars(p.accrued ?? 0, true)}</td><td className="p-3">{dollars(p.approved ?? 0, true)}</td><td className="p-3">{dollars(p.paid ?? 0, true)}</td>
        <td className="p-3">{staff.role === 'admin' && d.ended && (p.accrued ?? 0) !== 0 && <form action={commissionApprove}><input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={d.month} /><input type="hidden" name="staff_id" value={p.staff_id} /><button className={btn2}>Approve</button></form>}</td></tr>)}</Table>)}
      {staff.role === 'admin' && <p className="text-xs text-[var(--text-2)] mt-2">{d.ended ? 'The month has ended: its tiers are final.' : 'This month is still open. Approve it once it ends, so its tier is final.'}</p>}
      {staff.role === 'admin' && d.ended && d.rows.some((r) => r.status === 'accrued') && <form action={commissionApprove} className="mt-2"><input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={d.month} /><button className={btn}>Approve the whole month</button></form>}</Card>
    <Card title="Every line">{d.rows.length === 0 ? <Empty>Nothing yet.</Empty> : (
      <form action={commissionPay}><input type="hidden" name="back" value={back} />
        <Table head={['', 'Person', 'Stay', 'Nights', 'Counted on', 'Rate', 'Amount', 'Status']}>{d.rows.map((r) => <tr key={r.id} className="border-b border-[var(--line)]">
          <td className="p-3">{r.status === 'approved' && <input type="checkbox" name="ids" value={r.id} aria-label={`Pay ${r.number}`} />}</td><td className="p-3">{r.staff}</td><td className="p-3">{r.number}, {r.listing}{r.kind === 'adjust' ? ' (adjustment)' : ''}</td>
          <td className="p-3">{r.nights}</td><td className="p-3">{dollars(r.base_cents, true)}</td><td className="p-3">{r.bps / 100}%</td><td className="p-3">{dollars(r.amount_cents, true)}</td>
          <td className="p-3"><Badge tone={r.status === 'paid' ? 'dark' : r.status === 'approved' ? 'gold' : 'plain'}>{words(r.status)}</Badge>{r.paid_ref ? ` ${r.paid_ref}` : ''}</td></tr>)}</Table>
        {approved.length > 0 && <div className="grid sm:grid-cols-3 gap-2 items-end mt-3">
          <label className="text-sm">Paid by<select name="method" className={input} required><option value="etransfer">e-Transfer</option><option value="bank">Bank transfer</option><option value="wise">Wise</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
          <label className="text-sm">Reference<input name="reference" required maxLength={120} className={input} /></label>
          <div><button className={btn}>Mark the ticked lines paid</button></div>
          <p className="text-xs text-[var(--text-2)] sm:col-span-3">Approved lines not paid here go on the next pay run by themselves.</p></div>}
      </form>)}</Card>
  </>);
}
