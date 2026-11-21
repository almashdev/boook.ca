import { redirect } from 'next/navigation';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Table } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { expenseAdd, expenseVoid } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Ex = { rows: Array<{ id: string; listing: string; owner: string | null; spent_on: string; amount_cents: number; category: string; note: string; charge_owner: boolean; status: string; by: string | null }>; listings: Array<{ id: string; title: string; owned: boolean }> };
// Repairs and supplies for a property. Charged to the owner, it lands on their next statement with a notice.
export default async function Expenses({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/expenses');
  if (!['finance', 'operations', 'admin'].includes(staff.role)) redirect('/staff');
  const [sp, d] = await Promise.all([searchParams, door<Ex>(staff, 'staff_read', 'expenses')]);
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
        <label className="text-sm flex items-center gap-2"><input type="checkbox" name="charge_owner" defaultChecked /> Charge to the owner</label><div><button className={btn}>Add the expense</button></div></form>
    </Card>
    <Card>{d.rows.length === 0 ? <Empty>No expenses yet.</Empty> : (
      <Table head={['Date', 'Property', 'Kind', 'What', 'Amount', 'Charged to', 'State', '']}>{d.rows.map((e) => (
        <tr key={e.id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{e.spent_on}</td><td className="p-3">{e.listing}</td><td className="p-3">{e.category}</td><td className="p-3">{e.note}</td><td className="p-3">{dollars(e.amount_cents, true)}</td>
          <td className="p-3">{e.charge_owner ? e.owner ?? 'Owner' : 'BOOOK'}</td><td className="p-3"><Badge>{e.status.replace('_', ' ')}</Badge></td>
          <td className="p-3">{e.status === 'open' && (staff.role === 'finance' || staff.role === 'admin') && <form action={expenseVoid}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="back" value="/staff/expenses" /><button className={btn2}>Void</button></form>}</td></tr>))}</Table>)}</Card>
  </>);
}
