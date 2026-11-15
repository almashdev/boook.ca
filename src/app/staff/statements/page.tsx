import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, btn2, Card, Empty, Flash, Head, input, Table, when } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { statementBuild } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type List = { period: string; rows: Array<{ id: string; owner: string; owner_id: string; status: string; stays: number; net_cents: number; built_at: string; sent_at: string | null; payout: string | null }>; owners: Array<{ id: string; name: string }> };
const amt = (c: number) => (c < 0 ? `-${dollars(-c, true)}` : dollars(c, true));
// Owner statements for one month (Finance). The tick drafts last month's on the statement day; each draft is checked
// and sent here, which queues its payout.
export default async function Statements({ searchParams }: { searchParams: Promise<{ period?: string; error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/statements');
  if (staff.role !== 'finance' && staff.role !== 'admin') redirect('/staff');
  const sp = await searchParams;
  const period = /^\d{4}-\d{2}-01$/.test(sp.period ?? '') ? sp.period : undefined;
  const d = await door<List>(staff, 'staff_read', 'statements', period ? { period } : {});
  const prev = new Date(`${d.period}T12:00:00Z`); prev.setUTCMonth(prev.getUTCMonth() - 1);
  const next = new Date(`${d.period}T12:00:00Z`); next.setUTCMonth(next.getUTCMonth() + 1);
  const label = new Date(`${d.period}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (<>
    <Head title={`Owner statements: ${label}`} lead="Drafts are checked here before they go to the owner. Sending one queues its payout.">
      <Link className={btn2} href={`/staff/statements?period=${prev.toISOString().slice(0, 7)}-01`}>Earlier month</Link><Link className={btn2} href={`/staff/statements?period=${next.toISOString().slice(0, 7)}-01`}>Later month</Link></Head>
    <Flash sp={sp} />
    <Card>{d.rows.length === 0 ? <Empty>No statements for this month.</Empty> : (
      <Table head={['Owner', 'Status', 'Stays', 'Amount', 'Built', 'Sent', 'Payout']}>{d.rows.map((r) => (
        <tr key={r.id} className="border-b border-[var(--line)]"><td className="p-3"><Link className="underline" href={`/staff/statements/${r.id}`}>{r.owner}</Link></td><td className="p-3"><Badge tone={r.status === 'draft' ? 'gold' : 'dark'}>{r.status}</Badge></td>
          <td className="p-3">{r.stays}</td><td className="p-3 font-medium">{amt(r.net_cents)}</td><td className="p-3 whitespace-nowrap">{when(r.built_at)}</td><td className="p-3 whitespace-nowrap">{when(r.sent_at)}</td><td className="p-3">{r.payout ?? ''}</td></tr>))}</Table>)}</Card>
    <Card title="Build a draft for one owner">
      <form action={statementBuild} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="back" value={`/staff/statements?period=${d.period}`} /><input type="hidden" name="period" value={d.period} />
        <label className="text-sm">Owner<select name="owner_id" required className={input}><option value="">Pick an owner</option>{d.owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
        <button className={btn2}>Build the draft</button></form>
    </Card>
  </>);
}
