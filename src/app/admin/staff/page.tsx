import { Badge, btn2, Card, Empty, Flash, Head, input, Table, when, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { staffPaySet } from '@/server/actions/staff';
import { door, requireAdmin } from '@/server/session';

type S = { id: string; name: string; role: string; owner: boolean; active: boolean; last_sign_in_at: string | null };
type Term = { id: string; name: string; role: string; salary_cents: number | null; hourly_cents: number | null; currency: string | null; commission_bps: number | null; note: string | null; updated_at: string | null };
type Terms = { currency: string; rules: { sales_low_bps: number; sales_mid_bps: number; sales_high_bps: number; mid_nights: number; high_nights: number }; people: Term[] };
export default async function StaffPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireAdmin('/admin/staff');
  const sp = await searchParams;
  const [rows, terms] = await Promise.all([door<S[]>(staff, 'admin_read', 'staff'), door<Terms>(staff, 'admin_read', 'pay_terms')]);
  const r = terms.rules;
  return (<>
    <Head title="Staff" lead="People and roles are managed in the Almash hub. Ending someone there ends their access here at once." />
    <Flash sp={sp} />
    {rows.length === 0 ? <Empty>Nobody has signed in yet.</Empty> : (
      <Table head={['Name', 'Role', 'Access', 'Last sign-in']}>{rows.map((s) => <tr key={s.id} className="border-b border-gray-100"><td className="p-3 font-medium">{s.name}{s.owner ? ' (owner)' : ''}</td><td className="p-3 capitalize">{words(s.role)}</td><td className="p-3">{s.active ? <Badge tone="dark">Active</Badge> : <Badge>Ended</Badge>}</td><td className="p-3 whitespace-nowrap">{when(s.last_sign_in_at)}</td></tr>)}</Table>)}
    <Card title="Pay terms">
      <p className="text-sm text-[var(--text-2)] mb-3">Salaries are paid every pay period by the days in it; hourly people by the hours Finance enters on the pay run. Pay is in {terms.currency} unless a person has their own currency.
        Sales earn {r.sales_low_bps / 100}% of a stay&apos;s nights, {r.sales_mid_bps / 100}% from {r.mid_nights} nights in the month and {r.sales_high_bps / 100}% from {r.high_nights} (Settings, commission_rules). A rate here replaces the tiers for that person.</p>
      {terms.people.length === 0 ? <Empty>Nobody to pay yet.</Empty> : <ul className="divide-y divide-[var(--line)]">{terms.people.map((p) => <li key={p.id} className="py-3">
        <p className="text-sm"><strong>{p.name}</strong>, {words(p.role)}: {p.salary_cents ? `${dollars(p.salary_cents, true)} a month` : ''}{p.hourly_cents ? `${dollars(p.hourly_cents, true)} an hour` : ''}{!p.salary_cents && !p.hourly_cents ? 'no pay terms yet' : ''}
          {p.commission_bps !== null ? `, ${p.commission_bps / 100}% commission` : ''}{p.note ? ` (${p.note})` : ''}</p>
        <form action={staffPaySet} className="grid sm:grid-cols-6 gap-2 items-end mt-1"><input type="hidden" name="back" value="/admin/staff" /><input type="hidden" name="staff_id" value={p.id} />
          <label className="text-xs">Monthly salary<input name="salary" type="number" inputMode="decimal" min="1" step="0.01" defaultValue={p.salary_cents ? p.salary_cents / 100 : ''} className={input} /></label>
          <label className="text-xs">Hourly rate<input name="hourly" type="number" inputMode="decimal" min="1" step="0.01" defaultValue={p.hourly_cents ? p.hourly_cents / 100 : ''} className={input} /></label>
          <label className="text-xs">Currency<select name="currency" defaultValue={p.currency ?? ''} className={input}><option value="">{terms.currency} (default)</option><option value="USD">USD</option><option value="CAD">CAD</option></select></label>
          {p.role === 'sales' ? <label className="text-xs">Own commission %<input name="commission_pct" type="number" inputMode="decimal" min="0" max="50" step="0.5" defaultValue={p.commission_bps !== null ? p.commission_bps / 100 : ''} className={input} /></label> : <span />}
          <label className="text-xs">Reason<input name="reason" required minLength={5} maxLength={300} className={input} /></label>
          <div><button className={btn2}>Save</button></div></form></li>)}</ul>}
    </Card>
  </>);
}
