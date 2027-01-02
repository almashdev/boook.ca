import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Table, Rows } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { expenseRepeatAdd, expenseRepeatDo, expenseVoid, reimbursementDecide } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';
import { day } from '@/lib/dates';

type Ex = { rows: Array<{ id: string; listing: string; owner: string | null; spent_on: string; amount_cents: number; category: string; note: string; charge_owner: boolean; status: string; by: string | null; paid_with: 'own' | 'company'; reimburse_status: 'owed' | 'paid' | 'declined' | null; reimburse_note: string | null; receipt: string | null; mine: boolean }>;
  repeats: Array<{ id: string; listing: string; amount_cents: number; category: string; note: string; charge_owner: boolean; next_on: string; due: boolean }>;
  owed: Array<{ id: string; listing: string; by: string | null; spent_on: string; amount_cents: number; note: string; mine: boolean }>; listings: Array<{ id: string; title: string; owned: boolean }> };
const KINDS = [['repair', 'Repair'], ['supplies', 'Supplies'], ['cleaning', 'Cleaning'], ['utilities', 'Utilities'], ['furnishing', 'Furnishing'], ['other', 'Other']] as const;
const FILES = 'image/*,application/pdf';
const kind = (v: string) => KINDS.find(([k]) => k === v)?.[1] ?? v;
// Repairs and supplies for a property. Charged to the owner, it lands on their next statement with a notice.
export default async function Expenses({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/expenses');
  const [sp, d] = await Promise.all([searchParams, door<Ex>(staff, 'staff_read', 'expenses')]);
  const finance = staff.role === 'finance' || staff.role === 'admin';
  return (<>
    <Head title="Expenses" lead="Costs for a property. Charged to the owner, they come off the next statement." />
    <Flash sp={sp} />
    <Card title="Add an expense">
      <form action="/api/staff/expense-receipt" method="post" encType="multipart/form-data" className="grid sm:grid-cols-3 gap-2 items-end">
        <label className="text-sm">Property<select name="listing_id" required className={input}><option value="">Pick a property</option>{d.listings.map((l) => <option key={l.id} value={l.id}>{l.title}{l.owned ? '' : ' (BOOOK)'}</option>)}</select></label>
        <label className="text-sm">Amount ($)<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required className={input} /></label>
        <label className="text-sm">Date<input name="spent_on" type="date" className={input} /></label>
        <label className="text-sm">Kind<select name="category" className={input}>{KINDS.map(([v, w]) => <option key={v} value={v}>{w}</option>)}</select></label>
        <label className="text-sm sm:col-span-2">What it was for (the owner reads it)<input name="note" required minLength={3} maxLength={500} className={input} /></label>
        <label className="text-sm sm:col-span-3">Receipt, a photo or a PDF (optional)<input name="receipt" type="file" accept={FILES} className={input} /></label>
        <fieldset className="text-sm sm:col-span-3 grid gap-1"><legend className="font-medium">Whose money?</legend>
          <label className="flex items-center gap-2"><input type="radio" name="paid_with" value="own" required /> My own money (pay me back)</label>
          <label className="flex items-center gap-2"><input type="radio" name="paid_with" value="company" required /> Company card or cash</label></fieldset>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" role="switch" className="switch" name="charge_owner" defaultChecked /> Charge to the owner</label><div><button className={btn}>Add the expense</button></div></form>
    </Card>
    {d.owed.length > 0 && <Card title={finance ? 'Reimbursements owed' : 'Owed to you'}>
      <Rows id="expenses-owed" className="grid gap-3" data-testid="reimbursements-owed">{d.owed.map((e) => (
        <li key={e.id} className="grid gap-2 border-b border-[var(--line)] pb-3 text-sm">
          <p><strong>{dollars(e.amount_cents, true)}</strong> to {e.by ?? 'staff'}, {e.listing}, {day(e.spent_on)}: {e.note}</p>
          {finance && !e.mine ? <div className="flex flex-wrap gap-2 items-end">
            <form action={reimbursementDecide}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="decision" value="paid" /><input type="hidden" name="back" value="/staff/expenses" /><button className={btn}>Paid back</button></form>
            <form action={reimbursementDecide} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={e.id} /><input type="hidden" name="decision" value="declined" /><input type="hidden" name="back" value="/staff/expenses" />
              <label className="text-sm">Why it is declined<input name="reason" required minLength={3} maxLength={300} className={input} /></label><button className={btn2}>Decline</button></form>
          </div> : <p className="text-xs">{finance ? 'Someone else in Finance decides your own expense.' : 'Finance pays it back or tells you why not.'}</p>}
        </li>))}</Rows>
    </Card>}
    {(finance || d.repeats.length > 0) && <Card title="Monthly expenses">
      <p className="text-sm text-[var(--text-2)] mb-3">A cost that comes back every month. On its day Finance gets a To do. Nothing is recorded until you press Record it.</p>
      {d.repeats.length > 0 && <Rows id="expenses-monthly" className="grid gap-3 mb-4" data-testid="expenses-monthly">{d.repeats.map((e) => (
        <li key={e.id} className="grid gap-2 border-b border-[var(--line)] pb-3 text-sm">
          <p><strong>{dollars(e.amount_cents, true)}</strong>, {e.listing}, {kind(e.category)}: {e.note}{e.charge_owner ? ', charged to the owner' : ''}. {e.due ? <Badge tone="gold">Due {day(e.next_on)}</Badge> : `Next on ${day(e.next_on)}`}</p>
          {finance && <div className="flex flex-wrap gap-2 items-end">{e.due && <>
            <form action={expenseRepeatDo} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={e.id} /><input type="hidden" name="do" value="record" /><input type="hidden" name="back" value="/staff/expenses" />
              <label className="text-sm">Amount on the bill ($)<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required defaultValue={(e.amount_cents / 100).toFixed(2)} className={input} /></label><button className={btn}>Record it</button></form>
            <form action={expenseRepeatDo}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="do" value="skip" /><input type="hidden" name="back" value="/staff/expenses" /><button className={btn2}>Skip this month</button></form></>}
            <form action={expenseRepeatDo}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="do" value="stop" /><input type="hidden" name="back" value="/staff/expenses" /><button className={btn2}>Stop it</button></form></div>}
        </li>))}</Rows>}
      {finance && <details><summary className="text-sm underline cursor-pointer">Add a monthly expense</summary>
        <form action={expenseRepeatAdd} className="grid sm:grid-cols-3 gap-2 items-end mt-3"><input type="hidden" name="back" value="/staff/expenses" />
          <label className="text-sm">Property<select name="listing_id" required className={input}><option value="">Pick a property</option>{d.listings.map((l) => <option key={l.id} value={l.id}>{l.title}{l.owned ? '' : ' (BOOOK)'}</option>)}</select></label>
          <label className="text-sm">Amount ($)<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required className={input} /></label>
          <label className="text-sm">Day of the month<input name="day" type="number" inputMode="numeric" min={1} max={31} required defaultValue={1} className={input} /></label>
          <label className="text-sm">Kind<select name="category" defaultValue="utilities" className={input}>{KINDS.map(([v, w]) => <option key={v} value={v}>{w}</option>)}</select></label>
          <label className="text-sm sm:col-span-2">What it is for<input name="note" required minLength={3} maxLength={500} className={input} /></label>
          <label className="text-sm flex items-center gap-2"><input type="checkbox" role="switch" className="switch" name="charge_owner" /> Charge to the owner</label><div><button className={btn2}>Add it</button></div></form></details>}
    </Card>}
    <Card>{d.rows.length === 0 ? <Empty>No expenses yet.</Empty> : (
      <Table head={['Date', 'Property', 'Kind', 'What', 'Amount', 'Whose money', 'Charged to', 'State', 'Receipt', '']}>{d.rows.map((e) => (
        <tr key={e.id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{day(e.spent_on)}</td><td className="p-3">{e.listing}</td><td className="p-3">{kind(e.category)}</td><td className="p-3">{e.note}</td><td className="p-3">{dollars(e.amount_cents, true)}</td>
          <td className="p-3">{e.paid_with === 'own' ? `Own money, ${e.reimburse_status === 'paid' ? 'paid back' : e.reimburse_status === 'declined' ? `declined${e.reimburse_note ? `: ${e.reimburse_note}` : ''}` : 'owed'}` : 'Company'}</td>
          <td className="p-3">{e.charge_owner ? e.owner ?? 'Owner' : 'BOOOK'}</td><td className="p-3"><Badge>{e.status.replace('_', ' ')}</Badge></td>
          <td className="p-3">{e.receipt && <a href={`/api/files/${e.id}`} target="_blank" rel="noopener" className="underline">Open</a>}{e.status !== 'void' && (finance || !e.receipt) && <details><summary className="underline cursor-pointer whitespace-nowrap">{e.receipt ? 'Replace' : 'Add'}</summary>
            <form action="/api/staff/expense-receipt" method="post" encType="multipart/form-data" className="grid gap-2 mt-2"><input type="hidden" name="id" value={e.id} /><label className="text-sm">Photo or PDF<input name="receipt" type="file" accept={FILES} required className={input} /></label><div><button className={btn2}>Save the receipt</button></div></form></details>}</td>
          <td className="p-3">{e.status === 'open' && (staff.role === 'finance' || staff.role === 'admin') && <form action={expenseVoid}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="back" value="/staff/expenses" /><button className={btn2}>Void</button></form>}</td></tr>))}</Table>)}</Card>
  </>);
}
