import { redirect } from 'next/navigation';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Table } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { expenseAdd, expenseVoid, reimbursementDecide } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Ex = { rows: Array<{ id: string; listing: string; owner: string | null; spent_on: string; amount_cents: number; category: string; note: string; charge_owner: boolean; status: string; by: string | null; paid_with: 'own' | 'company'; reimburse_status: 'owed' | 'paid' | 'declined' | null; reimburse_note: string | null }>;
  owed: Array<{ id: string; listing: string; by: string | null; spent_on: string; amount_cents: number; note: string; mine: boolean }>; listings: Array<{ id: string; title: string; owned: boolean }> };
// Repairs and supplies for a property. Charged to the owner, it lands on their next statement with a notice.
export default async function Expenses({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/expenses');
  if (!['finance', 'operations', 'admin'].includes(staff.role)) redirect('/staff');
  const [sp, d] = await Promise.all([searchParams, door<Ex>(staff, 'staff_read', 'expenses')]);
  const finance = staff.role === 'finance' || staff.role === 'admin';
  return (<>
    <Head title="Expenses" lead="Repairs, supplies and other costs for a property. Charged to the owner, they come off the owner's next statement." />
    <Flash sp={sp} />
    <Card title="Add an expense">
      <form action={expenseAdd} className="grid sm:grid-cols-3 gap-2 items-end"><input type="hidden" name="back" value="/staff/expenses" />
        <label className="text-sm">Property<select name="listing_id" required className={input}><option value="">Pick a property</option>{d.listings.map((l) => <option key={l.id} value={l.id}>{l.title}{l.owned ? '' : ' (BOOOK)'}</option>)}</select></label>
        <label className="text-sm">Amount ($)<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required className={input} /></label>
        <label className="text-sm">Date<input name="spent_on" type="date" className={input} /></label>
        <label className="text-sm">Kind<select name="category" className={input}><option value="repair">Repair</option><option value="supplies">Supplies</option><option value="cleaning">Cleaning</option><option value="utilities">Utilities</option><option value="furnishing">Furnishing</option><option value="other">Other</option></select></label>
        <label className="text-sm sm:col-span-2">What it was for (the owner reads it)<input name="note" required minLength={3} maxLength={500} className={input} /></label>
        <fieldset className="text-sm sm:col-span-3 grid gap-1"><legend className="font-medium">Whose money?</legend>
          <label className="flex items-center gap-2"><input type="radio" name="paid_with" value="own" required /> My own money (pay me back)</label>
          <label className="flex items-center gap-2"><input type="radio" name="paid_with" value="company" required /> Company card or cash</label></fieldset>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" role="switch" className="switch" name="charge_owner" defaultChecked /> Charge to the owner</label><div><button className={btn}>Add the expense</button></div></form>
    </Card>
    {d.owed.length > 0 && <Card title={finance ? 'Reimbursements owed' : 'Owed to you'}>
      <ul className="grid gap-3" data-testid="reimbursements-owed">{d.owed.map((e) => (
        <li key={e.id} className="grid gap-2 border-b border-[var(--line)] pb-3 text-sm">
          <p><strong>{dollars(e.amount_cents, true)}</strong> to {e.by ?? 'staff'}, {e.listing}, {e.spent_on}: {e.note}</p>
          {finance && !e.mine ? <div className="flex flex-wrap gap-2 items-end">
            <form action={reimbursementDecide}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="decision" value="paid" /><input type="hidden" name="back" value="/staff/expenses" /><button className={btn}>Paid back</button></form>
            <form action={reimbursementDecide} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={e.id} /><input type="hidden" name="decision" value="declined" /><input type="hidden" name="back" value="/staff/expenses" />
              <label className="text-sm">Why it is declined<input name="reason" required minLength={3} maxLength={300} className={input} /></label><button className={btn2}>Decline</button></form>
          </div> : <p className="text-xs">{finance ? 'Someone else in Finance decides your own expense.' : 'Finance pays it back or tells you why not.'}</p>}
        </li>))}</ul>
    </Card>}
    <Card>{d.rows.length === 0 ? <Empty>No expenses yet.</Empty> : (
      <Table head={['Date', 'Property', 'Kind', 'What', 'Amount', 'Whose money', 'Charged to', 'State', '']}>{d.rows.map((e) => (
        <tr key={e.id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{e.spent_on}</td><td className="p-3">{e.listing}</td><td className="p-3">{e.category}</td><td className="p-3">{e.note}</td><td className="p-3">{dollars(e.amount_cents, true)}</td>
          <td className="p-3">{e.paid_with === 'own' ? `Own money, ${e.reimburse_status === 'paid' ? 'paid back' : e.reimburse_status === 'declined' ? `declined${e.reimburse_note ? `: ${e.reimburse_note}` : ''}` : 'owed'}` : 'Company'}</td>
          <td className="p-3">{e.charge_owner ? e.owner ?? 'Owner' : 'BOOOK'}</td><td className="p-3"><Badge>{e.status.replace('_', ' ')}</Badge></td>
          <td className="p-3">{e.status === 'open' && (staff.role === 'finance' || staff.role === 'admin') && <form action={expenseVoid}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="back" value="/staff/expenses" /><button className={btn2}>Void</button></form>}</td></tr>))}</Table>)}</Card>
  </>);
}
