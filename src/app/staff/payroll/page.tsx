import { redirect } from 'next/navigation';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Table, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { payrollStep } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Line = { id: string; name: string; role: string; salary_cents: number; hours: number; hourly_cents: number; commission_cents: number; adjust_cents: number; adjust_note: string | null; total_cents: number; currency: string; paid_at: string | null; paid_method: string | null; paid_ref: string | null };
type Run = { id: string; start: string; end: string; status: string; by: string | null; sent_by: string | null; approved_at: string | null; paid_at: string | null; lines: Line[] };
type Data = { runs: Run[]; next_start: string; next_end: string; currency: string };
const STATE: Record<string, string> = { draft: 'Draft (Finance)', for_approval: 'Waiting for an Admin', approved: 'Approved, to be paid', paid: 'Paid' };

// Pay every two weeks: Finance prepares and sends, an Admin approves and records the payments. Nothing is paid by itself.
export default async function Payroll({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/payroll');
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff');
  const sp = await searchParams;
  const d = await door<Data>(staff, 'staff_read', 'payroll', {});
  const back = '/staff/payroll', admin = staff.role === 'admin';
  const hid = (id: string) => (<><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={id} /></>);
  return (<>
    <Head title="Payroll" lead="Salary by the days of the period, hours times the hourly rate, approved commissions and adjustments with a reason. Pay terms are set by an Admin on Staff." />
    <Flash sp={sp} />
    <Card title="Start a pay run">
      <form action={payrollStep} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="back" value={back} /><input type="hidden" name="step" value="start" />
        <label className="text-sm">From<input name="start" type="date" defaultValue={d.next_start} required className={input} /></label>
        <label className="text-sm">To<input name="end" type="date" defaultValue={d.next_end} required className={input} /></label>
        <button className={btn}>Start the run</button></form></Card>
    {d.runs.length === 0 ? <Empty>No pay run yet.</Empty> : d.runs.map((r) => (
      <Card key={r.id} title={`${r.start} to ${r.end}`} warn={r.status === 'for_approval' && admin}>
        <p className="text-sm mb-2"><Badge tone={r.status === 'paid' ? 'dark' : 'gold'}>{STATE[r.status] ?? words(r.status)}</Badge> {r.by ? `Started by ${r.by}.` : ''} {r.sent_by ? `Sent by ${r.sent_by}.` : ''}</p>
        <Table head={['Person', 'Salary', 'Hours', 'Commission', 'Adjustment', 'Total', r.status === 'draft' ? 'Change' : 'Paid']}>{r.lines.map((l) => <tr key={l.id} className="border-b border-[var(--line)] align-top">
          <td className="p-3">{l.name} <span className="text-xs text-[var(--text-2)]">{words(l.role)}</span></td><td className="p-3">{dollars(l.salary_cents, true)}</td>
          <td className="p-3">{l.hourly_cents ? `${l.hours} at ${dollars(l.hourly_cents, true)}` : ''}</td><td className="p-3">{dollars(l.commission_cents, true)}</td>
          <td className="p-3">{l.adjust_cents ? `${dollars(l.adjust_cents, true)}: ${l.adjust_note}` : ''}</td><td className="p-3 font-semibold">{dollars(l.total_cents, true)} {l.currency}</td>
          <td className="p-3">{r.status === 'draft' ? <form action={payrollStep} className="grid gap-1 min-w-48">{hid(r.id)}<input type="hidden" name="step" value="line" /><input type="hidden" name="line_id" value={l.id} />
            <label className="text-xs">Hours<input name="hours" type="number" inputMode="numeric" min="0" max="400" step="0.25" defaultValue={l.hours} className={input} /></label>
            <label className="text-xs">Adjustment $ (minus for a deduction)<input name="adjust" type="number" inputMode="decimal" step="0.01" defaultValue={l.adjust_cents ? l.adjust_cents / 100 : ''} className={input} /></label>
            <label className="text-xs">Reason<input name="adjust_note" maxLength={300} defaultValue={l.adjust_note ?? ''} className={input} /></label><button className={btn2}>Save</button></form>
            : l.paid_at ? `${l.paid_at.slice(0, 10)}, ${words(l.paid_method)} ${l.paid_ref ?? ''}` : admin && r.status === 'approved' ? <form action={payrollStep} className="grid gap-1 min-w-48">{hid(r.id)}<input type="hidden" name="step" value="paid" /><input type="hidden" name="line_id" value={l.id} />
              <select name="method" className={input}><option value="bank">Bank transfer</option><option value="wise">Wise</option><option value="etransfer">e-Transfer</option><option value="cash">Cash</option><option value="other">Other</option></select>
              <input name="reference" required aria-label="Reference" maxLength={120} className={input} /><button className={btn2}>Paid</button></form> : 'Not yet'}</td></tr>)}</Table>
        <div className="flex flex-wrap gap-2 mt-3">
          {r.status === 'draft' && <><form action={payrollStep}>{hid(r.id)}<input type="hidden" name="step" value="refresh" /><button className={btn2}>Work it out again</button></form>
            <form action={payrollStep}>{hid(r.id)}<input type="hidden" name="step" value="send" /><button className={btn}>Send for approval</button></form></>}
          {r.status === 'for_approval' && <form action={payrollStep}>{hid(r.id)}<input type="hidden" name="step" value="back" /><button className={btn2}>Back to draft</button></form>}
          {r.status === 'for_approval' && admin && <form action={payrollStep}>{hid(r.id)}<input type="hidden" name="step" value="approve" /><button className={btn}>Approve the run</button></form>}
          {r.status === 'approved' && admin && <form action={payrollStep} className="flex flex-wrap gap-2 items-end">{hid(r.id)}<input type="hidden" name="step" value="paid" />
            <label className="text-sm">Paid by<select name="method" className={input}><option value="bank">Bank transfer</option><option value="wise">Wise</option><option value="etransfer">e-Transfer</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
            <label className="text-sm">Reference<input name="reference" required maxLength={120} className={input} /></label><button className={btn}>Everyone left is paid</button></form>}
        </div>
      </Card>))}
  </>);
}
