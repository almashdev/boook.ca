import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, Card, Empty, Head, Table, when, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { door, requireStaff } from '@/server/session';

type Money = { payments: Array<{ id: string; kind: string; method: string; amount_cents: number; captured_cents: number; status: string; provider: string; at: string; number: string; booking_id: string }>; month: { received_cents: number; refunded_cents: number }; held_cents: number };
const KIND: Record<string, string> = { stay: 'Payment', extra: 'Extra charge', refund: 'Refund', deposit_hold: 'Deposit hold' };

// Payments view (Finance and Admin). Deposit holds are listed, and are never part of the money received.
export default async function MoneyPage() {
  const staff = await requireStaff('/staff/money');
  if (staff.role !== 'finance' && staff.role !== 'admin') redirect('/staff');
  const m = await door<Money>(staff, 'staff_read', 'money');
  return (<>
    <Head title="Money" lead="Payments, refunds and deposit holds, newest first. A hold is not money received." />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">{([['Received this month', m.month.received_cents], ['Refunded this month', m.month.refunded_cents], ['On hold now (not revenue)', m.held_cents]] as Array<[string, number]>).map(([k, v]) => (
      <div key={k} className="bg-[var(--bg)] border border-[var(--line)] p-4"><p className="text-sm text-[var(--text-2)]">{k}</p><p className="text-2xl font-bold">{dollars(v, true)}</p></div>))}</div>
    <Card>{m.payments.length === 0 ? <Empty>No payments yet.</Empty> : (
      <Table head={['When', 'Stay', 'What', 'How', 'Amount', 'State']}>{m.payments.map((p) => (
        <tr key={p.id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{when(p.at)}</td><td className="p-3"><Link href={`/staff/requests/${p.booking_id}`} className="underline">{p.number}</Link></td><td className="p-3">{KIND[p.kind] ?? p.kind}</td>
          <td className="p-3">{words(p.method)}{p.provider === 'manual' ? ', recorded by hand' : p.provider === 'fake' ? ', test' : ''}</td><td className="p-3 font-medium">{p.kind === 'refund' ? '-' : ''}{dollars(p.amount_cents, true)}</td>
          <td className="p-3"><Badge tone={p.status === 'failed' || p.status === 'expired' ? 'warn' : p.status === 'held' ? 'gold' : 'plain'}>{words(p.status)}</Badge></td></tr>))}</Table>)}</Card>
  </>);
}
