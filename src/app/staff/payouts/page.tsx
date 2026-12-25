import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, btn2, Card, Empty, Flash, Head, input, Table, when } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { payoutAwxCheck, payoutAwxLine } from '@/lib/payout-awx';
import { payoutAwxRelease, payoutHold, payoutManual } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Row = { id: string; reference: string; party: { kind: string; name: string; url: string } | null; amount_cents: number; status: string; eligible_at: string; sent_at: string | null; error: string | null; hold_reason: string | null; manual: boolean; account: boolean; tried: boolean; waiting: boolean; stopped: boolean; awx_ref: string | null };
// Money out to owners and partners through the payout queue. A person without a payout account is paid by bank
// transfer and the reference recorded here.
export default async function Payouts({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/payouts');
  if (staff.role !== 'finance' && staff.role !== 'admin') redirect('/staff');
  const [sp, rows] = await Promise.all([searchParams, door<Row[]>(staff, 'staff_read', 'payouts')]);
  return (<>
    <Head title="Payouts" lead="Owner statements and partner commissions. The tick sends each one to its payout account when its hold ends." />
    <Flash sp={sp} />
    <Card>{rows.length === 0 ? <Empty>No payouts yet.</Empty> : (
      <Table head={['For', 'Amount', 'State', 'Due', 'Account', 'Action']}>{rows.map((y) => (
        <tr key={y.id} className="border-b border-[var(--line)] align-top"><td className="p-3">{y.party ? <Link className="underline" href={y.party.url}>{y.party.name}</Link> : 'Unknown'} <span className="text-xs text-[var(--text-2)]">{y.party?.kind}</span></td>
          <td className="p-3 font-medium">{dollars(y.amount_cents, true)}</td><td className="p-3"><Badge tone={y.status === 'failed' ? 'warn' : y.status === 'held' ? 'gold' : 'plain'}>{y.status}</Badge>{y.manual ? ' by bank transfer' : ''}{y.error ? <p className="text-xs">{y.error}</p> : null}{y.hold_reason ? <p className="text-xs">{y.hold_reason}</p> : null}{payoutAwxLine(y) ? <p className="text-xs">{payoutAwxLine(y)}</p> : null}</td>
          <td className="p-3 whitespace-nowrap">{y.sent_at ? `Sent ${when(y.sent_at)}` : when(y.eligible_at)}</td><td className="p-3">{y.account ? 'Ready' : 'None'}</td>
          <td className="p-3">{['pending', 'held', 'failed'].includes(y.status) && <div className="grid gap-2">
            {!y.tried && !y.waiting && <form action={payoutManual} className="flex flex-wrap gap-1 items-end"><input type="hidden" name="id" value={y.id} /><input type="hidden" name="back" value="/staff/payouts" /><label className="text-xs">Bank transfer reference<input name="reference" required minLength={3} className={input} /></label><button className={btn2}>Record as paid</button></form>}
            <form action={payoutHold} className="flex flex-wrap gap-1 items-end"><input type="hidden" name="id" value={y.id} /><input type="hidden" name="back" value="/staff/payouts" /><input type="hidden" name="hold" value={y.status === 'pending' ? 'true' : 'false'} />
              {y.status === 'pending' && <label className="text-xs">Why hold it<input name="reason" className={input} /></label>}<button className={btn2}>{y.status === 'pending' ? 'Hold' : 'Send again'}</button></form></div>}
            {staff.role === 'admin' && (y.stopped || (y.tried && y.status !== 'sending')) && <form action={payoutAwxRelease} className="mt-2 grid gap-1"><input type="hidden" name="id" value={y.id} /><input type="hidden" name="back" value="/staff/payouts" />
              <label className="text-xs flex items-start gap-2"><input type="checkbox" name="checked" value="true" required />{payoutAwxCheck(y)}</label><button className={btn2}>Take it off Airwallex</button></form>}</td></tr>))}</Table>)}</Card>
  </>);
}
