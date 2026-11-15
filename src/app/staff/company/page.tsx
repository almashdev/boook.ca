import { redirect } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { companyStep } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Figures = {
  booked: { stays: number; nights: number; nights_cents: number; cleaning_cents: number; tax_cents: number; owner_share_cents: number; fee_cents: number; own_places_cents: number; damage_cents: number };
  cash: { received_cents: number; refunded_cents: number; payouts_cents: number };
  costs: { expenses_cents: number; staff_commission_cents: number; partner_commission_cents: number; payroll: Record<string, number> };
  statements: { owners: number; sent: number; net_to_owners_cents: number };
  earned_cents: number; result_cents: number; stays: Array<{ number: string; listing: string; check_in: string; check_out: string; owned: boolean; sales: string | null }>;
};
type Data = { month: string; ended: boolean; status: string; note: string | null; built_at: string | null; final_at: string | null; final_by: string | null; figures: Figures; months: Array<{ period: string; status: string }> };

const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => <div className={`flex justify-between py-1 border-b border-[var(--line)] ${strong ? 'font-semibold' : ''}`}><span>{k}</span><span>{v}</span></div>;
const $ = (c: number) => dollars(c, true);

// The company's month: what was booked (stays checked out in the month), the cash that moved, the costs and the result.
// Drafted by the tick on the first of the month, checked by Finance, made final by an Admin; printable and as a CSV.
export default async function Company({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; month?: string }> }) {
  const staff = await requireStaff('/staff/company');
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff');
  const sp = await searchParams;
  const d = await door<Data>(staff, 'staff_read', 'company', { month: sp.month && /^\d{4}-\d{2}(-\d{2})?$/.test(sp.month) ? sp.month.slice(0, 7) + '-01' : '' });
  const f = d.figures, back = `/staff/company?month=${d.month}`;
  return (<>
    <Head title={`Company statement, ${d.month.slice(0, 7)}`} lead="Booked: stays that checked out in the month. Cash: money that moved in the month. Salaries are paid in their own currency and shown apart." />
    <Flash sp={sp} />
    <p className="text-sm mb-3 flex flex-wrap gap-3 print:hidden">{d.months.map((m) => <a key={m.period} className="underline" href={`/staff/company?month=${m.period}`}>{m.period.slice(0, 7)}{m.status === 'final' ? ' (final)' : ''}</a>)}
      <a className="underline" href={`/staff/company/export?month=${d.month}`}>Download as a spreadsheet (CSV)</a></p>
    <p className="mb-3"><Badge tone={d.status === 'final' ? 'dark' : 'gold'}>{d.status === 'final' ? `Final${d.final_by ? `, by ${d.final_by}` : ''}` : d.status === 'draft' ? 'Draft' : 'Live figures (not drafted yet)'}</Badge></p>
    <div className="grid md:grid-cols-2 gap-4">
      <Card title="Booked"><Row k="Stays" v={String(f.booked.stays)} /><Row k="Nights" v={String(f.booked.nights)} /><Row k="Nights revenue" v={$(f.booked.nights_cents)} /><Row k="Cleaning fees" v={$(f.booked.cleaning_cents)} />
        <Row k="Taxes collected (to remit)" v={$(f.booked.tax_cents)} /><Row k="Owners' share" v={$(f.booked.owner_share_cents)} /><Row k="Management fees" v={$(f.booked.fee_cents)} /><Row k="Our own places" v={$(f.booked.own_places_cents)} /><Row k="Damage kept from holds" v={$(f.booked.damage_cents)} /></Card>
      <Card title="Cash"><Row k="Received from guests" v={$(f.cash.received_cents)} /><Row k="Refunded" v={$(f.cash.refunded_cents)} /><Row k="Paid out to owners and partners" v={$(f.cash.payouts_cents)} />
        <Row k="Owner statements" v={`${f.statements.sent} of ${f.statements.owners} sent`} /><Row k="Net to owners on statements" v={$(f.statements.net_to_owners_cents)} /></Card>
      <Card title="Costs"><Row k="Our expenses" v={$(f.costs.expenses_cents)} /><Row k="Sales commissions" v={$(f.costs.staff_commission_cents)} /><Row k="Partner commissions" v={$(f.costs.partner_commission_cents)} />
        {Object.entries(f.costs.payroll).map(([cur, c]) => <Row key={cur} k={`Pay sent (${cur})`} v={`${$(c)} ${cur}`} />)}</Card>
      <Card title="Result (CAD, before pay)"><Row k="Earned" v={$(f.earned_cents)} /><Row k="Less expenses and commissions" v={$(f.earned_cents - f.result_cents)} /><Row k="Result" v={$(f.result_cents)} strong /></Card>
    </div>
    <Card title={`Stays in the month (${f.stays.length})`}><ul className="text-sm divide-y divide-[var(--line)]">{f.stays.map((s) => <li key={s.number} className="py-1">{s.number}, {s.listing}, {s.check_in} to {s.check_out}{s.owned ? ', owner' : ', ours'}{s.sales ? `, credited to ${s.sales}` : ''}</li>)}</ul></Card>
    {d.ended && d.status !== 'final' && <Card title="Check and close">
      <form action={companyStep} className="grid gap-2 print:hidden"><input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={d.month} />
        <label className="text-sm">Note for the record (optional)<input name="note" maxLength={1000} defaultValue={d.note ?? ''} className={input} /></label>
        <div className="flex gap-2"><button name="step" value="build" className={btn2}>Draft it again from today&apos;s figures</button>{staff.role === 'admin' && <button name="step" value="final" className={btn}>Make it final</button>}</div></form></Card>}
    {d.note && <p className="text-sm">Note: {d.note}</p>}
  </>);
}
