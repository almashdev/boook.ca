import { btn2, Card, Flash, Head, Rows } from '@/features/portal/ui';
import { payoutApprove, payoutBankVerify, payoutSwitch } from '@/server/actions/staff';
import { dollars } from '@/lib/money';
import { door, requireAdmin } from '@/server/session';

type Data = {
  banks: Array<{ id: string; holder: string; institution_no: string; transit_no: string; last4: string; owner: string | null }>;
  waiting: Array<{ id: string; owner: string | null; reference: string; amount_cents: number; eligible_at: string; bank_verified: boolean }>;
  failed: Array<{ id: string; reference: string; amount_cents: number; error: string | null }>;
  on: boolean;
};
const money = (c: number) => dollars(c, true);
// Owner payouts through Airwallex (REQ-088). An owner's bank account is verified here first; each payout is approved here
// before the job sends it. A payout with no approval, or whose owner has no verified account, is paid by hand (an Admin To do).
export default async function PayoutsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireAdmin('/admin/payouts');
  const d = await door<Data>(staff, 'admin_read', 'payout_approvals');
  return (<>
    <Head title="Payout approvals" lead="Check the bank account, then approve. Nothing is sent without you." />
    <Flash sp={await searchParams} />
    <Card title="Sending">
      <form action={payoutSwitch} className="flex items-center gap-3"><input type="hidden" name="back" value="/admin/payouts" /><input type="hidden" name="on" value={d.on ? 'false' : 'true'} />
        <span>{d.on ? 'On: approved payouts are sent through Airwallex.' : 'Off: nothing is sent through Airwallex.'}</span><button className={btn2}>{d.on ? 'Turn off' : 'Turn on'}</button></form>
    </Card>
    <Card title="Bank accounts to verify">
      {d.banks.length === 0 ? <p className="text-gray-600">None waiting.</p> : <Rows id="payout-banks" className="grid gap-2">{d.banks.map((b) => <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
        <span>{b.owner ?? 'Owner'}: {b.holder}, institution {b.institution_no}, transit {b.transit_no}, account ending {b.last4}</span>
        <form action={payoutBankVerify}><input type="hidden" name="back" value="/admin/payouts" /><input type="hidden" name="id" value={b.id} /><button className={btn2}>Verified with the owner</button></form></li>)}</Rows>}
    </Card>
    <Card title="Payouts to approve">
      {d.waiting.length === 0 ? <p className="text-gray-600">None waiting.</p> : <Rows id="payouts-waiting" className="grid gap-2">{d.waiting.map((w) => <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
        <span>{w.owner ?? 'Payee'}: {money(w.amount_cents)} for {w.reference}</span>
        {w.bank_verified ? <form action={payoutApprove}><input type="hidden" name="back" value="/admin/payouts" /><input type="hidden" name="id" value={w.id} /><button className={btn2}>Approve</button></form>
          : <span className="text-sm text-gray-600">No verified bank account: paid by hand</span>}</li>)}</Rows>}
    </Card>
    {d.failed.length > 0 && <Card title="Failed payouts"><Rows id="payouts-failed" className="grid gap-2">{d.failed.map((f) => <li key={f.id}>{money(f.amount_cents)} for {f.reference}: {f.error ?? 'failed'}</li>)}</Rows></Card>}
  </>);
}
