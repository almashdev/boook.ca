import Link from 'next/link';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Table, when, words } from '@/features/portal/ui';
import { BankReceipts, type BankReceiptData } from '@almash/kit/payments/BankReceipts';
import { etransferSettle, etransferSwitch } from '@/server/actions/staff';
import { dollars } from '@/lib/money';
import { day } from '@/lib/dates';
import { partsNote } from '@/lib/pay-plan';
import { door, requireStaff } from '@/server/session';

type Money = { payments: Array<{ id: string; kind: string; method: string; amount_cents: number; captured_cents: number; status: string; provider: string; at: string; number: string; booking_id: string }>; month: { received_cents: number; refunded_cents: number }; held_cents: number;
  parts: { on: boolean; rows: Array<{ booking_id: string; number: string; customer: string; n: number; due_on: string; open_cents: number; late: boolean }> } };
const KIND: Record<string, string> = { stay: 'Payment', extra: 'Extra charge', refund: 'Refund', deposit_hold: 'Deposit hold' };

// Payments view (Finance and Admin). Deposit holds are listed, and are never part of the money received.
export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const staff = await requireStaff('/staff/money');
  const [m, e] = await Promise.all([door<Money>(staff, 'staff_read', 'money'), door<BankReceiptData>(staff, 'staff_read', 'bank_receipts')]);
  return (<>
    <Head title="Money" lead="Payments, refunds and deposit holds, newest first. A hold is not money received." />
    <Flash sp={sp} />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">{([['Received this month', m.month.received_cents], ['Refunded this month', m.month.refunded_cents], ['On hold now (not revenue)', m.held_cents]] as Array<[string, number]>).map(([k, v]) => (
      <div key={k} className="bg-[var(--bg)] border border-[var(--line)] p-4"><p className="text-sm text-[var(--text-2)]">{k}</p><p className="text-2xl font-bold">{dollars(v, true)}</p></div>))}</div>
    {e.waiting.length || e.settled.length || e.owner ? <Card title="e-Transfers"><BankReceipts data={e} money={(c) => dollars(c, true)} time={when} settle={etransferSettle} setSwitch={etransferSwitch}
      look={{ box: 'grid gap-4', bar: 'flex flex-wrap items-center justify-between gap-3 text-sm', list: 'grid gap-4', row: 'grid gap-2 border-t border-[var(--line)] pt-4', title: 'font-medium', note: 'text-sm text-[var(--text-2)]', warn: 'text-sm font-medium', form: 'flex flex-wrap items-end gap-2 text-sm', field: input, main: btn, plain: btn2 }} /></Card> : null}
    {m.parts.rows.length > 0 && <Card title="Parts of long stays">
      <p className="text-sm text-[var(--text-2)] mb-3">{partsNote(m.parts)}</p>
      <ul className="grid gap-2 text-sm">{m.parts.rows.map((x) => <li key={`${x.booking_id}-${x.n}`} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2"><span><Link href={`/staff/requests/${x.booking_id}`} className="underline">{x.number}</Link>, {x.customer}, part {x.n}, {day(x.due_on)}</span><span className="flex items-center gap-2"><strong>{dollars(x.open_cents, true)}</strong>{x.late && <Badge tone="warn">Late</Badge>}</span></li>)}</ul></Card>}
    <Card>{m.payments.length === 0 ? <Empty>No payments yet.</Empty> : (
      <Table head={['When', 'Stay', 'What', 'How', 'Amount', 'State']}>{m.payments.map((p) => (
        <tr key={p.id} className="border-b border-[var(--line)]"><td className="p-3 whitespace-nowrap">{when(p.at)}</td><td className="p-3"><Link href={`/staff/requests/${p.booking_id}`} className="underline">{p.number}</Link></td><td className="p-3">{KIND[p.kind] ?? p.kind}</td>
          <td className="p-3"><span className="inline-block first-letter:uppercase">{words(p.method)}{p.provider === 'manual' ? ', recorded by hand' : p.provider === 'fake' ? ', test' : p.method === 'gift' ? ' card, paid when it was sold' : ''}</span></td><td className="p-3 font-medium">{p.kind === 'refund' ? '-' : ''}{dollars(p.amount_cents, true)}</td>
          <td className="p-3"><Badge tone={p.status === 'failed' || p.status === 'expired' ? 'warn' : p.status === 'held' ? 'gold' : 'plain'}>{words(p.status)}</Badge></td></tr>))}</Table>)}</Card>
  </>);
}
