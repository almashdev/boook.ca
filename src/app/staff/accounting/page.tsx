import Link from 'next/link';
import { btn, btn2, Card, Empty, Flash, Head, input, Table } from '@/features/portal/ui';
import { DbRefusal } from '@/lib/db/repo';
import { VIEWS, isDay, isView, ledgerTables } from '@/features/staff/ledger';
import { ledgerEntry, ledgerPeriod } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';
import { day } from '@/lib/dates';
import { monthName } from '@/lib/clock';

// Accounting (the in-house ledger, @almash/ledger): every money event is posted as a balanced entry within a minute,
// once. Finance and Admin read the trial balance, P&L, balance sheet, general ledger, GST/HST return and payouts owed,
// write manual entries, close months and download any view as CSV or PDF for the accountant.
export const dynamic = 'force-dynamic';
type R = Record<string, unknown>;
const LINES = [1, 2, 3, 4];
export default async function Accounting({ searchParams }: { searchParams: Promise<{ view?: string; from?: string; to?: string; account?: string; error?: string; ok?: string }> }) {
  const st = await requireStaff('/staff/accounting');
  const sp = await searchParams;
  const view = isView(sp.view ?? '') ? sp.view! : 'tb';
  const q = { view, ...(isDay(sp.from ?? '') ? { from: sp.from } : {}), ...(isDay(sp.to ?? '') ? { to: sp.to } : {}), ...(sp.account && /^\d{4}$/.test(sp.account) ? { account: sp.account } : {}) };
  let d: R | null = null, error = '';
  try { d = await door<R>(st, 'staff_read', 'accounting', q); } catch (e) { if (!(e instanceof DbRefusal)) throw e; error = e.message; }
  const qs = (k: string, more: Record<string, string> = {}) => new URLSearchParams({ view: k, from: String(d?.from ?? ''), to: String(d?.to ?? ''), ...more }).toString();
  const accounts = Array.isArray(d?.accounts) ? (d.accounts as Array<{ code: string; name: string }>) : [];
  const periods = Array.isArray(d?.periods) ? (d.periods as Array<{ month: string; closed_at: string; by: string | null }>) : [];
  const back = `/staff/accounting?${new URLSearchParams({ view }).toString()}`;
  return (<>
    <Head title="Accounting" lead={`BOOOK keeps its own books. Every stay payment, charge, refund, tip, commission and payout is posted as a balanced entry within a minute, once. Amounts are in ${String(d?.currency ?? 'CAD')}.`} />
    <Flash sp={sp} />
    <nav className="flex flex-wrap gap-2 mb-4" aria-label="Accounting views">{Object.entries(VIEWS).map(([k, label]) => <Link key={k} className={k === view ? btn : btn2} href={`/staff/accounting?${qs(k)}`} aria-current={k === view ? 'page' : undefined}>{label}</Link>)}</nav>
    <form className="flex flex-wrap gap-2 items-end mb-4" method="get" action="/staff/accounting">
      <input type="hidden" name="view" value={view} />
      {view === 'tb' || view === 'bs' ? null : <label className="text-sm">From<input type="date" name="from" defaultValue={String(d?.from ?? '')} className={input} /></label>}
      <label className="text-sm">{view === 'tb' || view === 'bs' ? 'As of' : 'To'}<input type="date" name="to" defaultValue={String(d?.to ?? '')} className={input} /></label>
      {view === 'gl' ? <label className="text-sm">Account (blank: all)<input name="account" inputMode="numeric" maxLength={4} defaultValue={sp.account ?? ''} placeholder="2000" className={input} /></label> : null}
      <button className={btn2}>Show</button>
      {d ? <><a className={btn2} href={`/staff/accounting/export?${qs(view, { format: 'csv', ...(sp.account ? { account: sp.account } : {}) })}`} data-testid="ledger-csv">Download CSV</a>
        <a className={btn2} href={`/staff/accounting/export?${qs(view, { format: 'pdf', ...(sp.account ? { account: sp.account } : {}) })}`}>Download PDF</a></> : null}
    </form>
    {error ? <p role="alert" className="mb-4 border-l-4 border-[var(--destructive)] bg-[var(--bg)] p-3 text-sm">{error}</p> : null}
    {d ? ledgerTables(d).map((x) => <Card key={x.title} title={x.title}>{x.rows.length === 0 ? <Empty>Nothing in this period.</Empty> : <Table head={x.head}>{x.rows.map((r, i) => <tr key={i} className="border-b border-[var(--line)]">{r.map((c, j) => <td key={j} className="p-3 break-words">{c}</td>)}</tr>)}</Table>}</Card>) : null}
    {d && view === 'journal' ? <>
      <Card title="Write a manual entry">
        <p className="text-sm text-[var(--text-2)] mb-3">For what the site does not post itself: bank fees, GST/HST paid on bills (account 1300), a remittance to the CRA, an opening balance. Debits must equal credits. Entries are never changed; reverse one instead.</p>
        <form action={ledgerEntry} className="grid gap-3"><input type="hidden" name="back" value={back} />
          <div className="grid md:grid-cols-3 gap-2"><label className="text-sm">Date<input type="date" name="posted_on" className={input} /></label>
            <label className="text-sm">What it is for<input name="memo" required minLength={2} maxLength={300} className={input} /></label>
            <label className="text-sm">Reference (optional)<input name="ref" maxLength={80} className={input} /></label></div>
          {LINES.map((i) => <div className="grid md:grid-cols-3 gap-2" key={i}><label className="text-sm">Account {i}<select name={`account_${i}`} defaultValue="" className={input}><option value="">None</option>{accounts.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
            <label className="text-sm">Debit {i}<input name={`debit_${i}`} inputMode="decimal" className={input} /></label><label className="text-sm">Credit {i}<input name={`credit_${i}`} inputMode="decimal" className={input} /></label></div>)}
          <div><button className={btn}>Post the entry</button></div></form></Card>
      <Card title="Reverse a manual entry"><form action={ledgerEntry} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="action" value="reverse" /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Entry number<input name="id" inputMode="numeric" required className={input} /></label><button className={btn2}>Reverse it</button></form></Card>
      <Card title="Close a month">
        <p className="text-sm text-[var(--text-2)] mb-3">A closed month takes no manual entries; anything posted for it lands on the first open day after. Close a month once the bank and card statements match.</p>
        <form action={ledgerPeriod} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="back" value={back} /><label className="text-sm">Month (any day in it)<input type="date" name="month" required className={input} /></label><button className={btn2}>Close the month</button></form>
        {periods.length > 0 && <ul className="text-sm mt-3">{periods.map((p) => <li key={p.month}>{monthName(String(p.month))} closed {day(String(p.closed_at))}{p.by ? ` by ${p.by}` : ''}</li>)}</ul>}
        {st.role === 'admin' && periods.length ? <form action={ledgerPeriod} className="flex flex-wrap gap-2 items-end mt-3"><input type="hidden" name="action" value="reopen" /><input type="hidden" name="back" value={back} />
          <label className="text-sm">Reopen<select name="month" className={input}>{periods.map((p) => <option key={p.month} value={p.month}>{monthName(String(p.month))}</option>)}</select></label><button className={btn2}>Reopen</button></form> : null}
      </Card></> : null}
  </>);
}
