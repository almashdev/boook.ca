import { rpc } from '@/lib/db/repo';
import { Box, btnGold, btnLine, day, money, Note, OwnerPage, STATUS } from '@/features/owner/ui';
import { payoutCheck, payoutSetup } from '@/server/actions/owner';
import { requireOwner } from '@/server/owners';

type Payouts = { account: { enabled: boolean; submitted: boolean; due: string[] } | null; payouts: Array<{ amount_cents: number; status: string; eligible_at: string; sent_at: string | null; manual: boolean; statement: string | null }> };
// The payout account lives at our payment provider: bank details are typed there, never on this site.
export default async function OwnerPayouts({ searchParams }: { searchParams: Promise<{ error?: string; setup?: string }> }) {
  const { guest, home } = await requireOwner('/owner/payouts');
  const [sp, p] = await Promise.all([searchParams, rpc<Payouts>('owner_payouts', { p_session: guest.session })]);
  return (
    <OwnerPage title="Payouts" lead="Each sent statement is paid to your payout account a few days after it is sent." current="/owner/payouts" unread={home.unread}>
      <Note sp={sp} />
      <Box title="Your payout account">
        {p.account?.enabled ? <p>Ready. Payouts go to the bank account you gave our payment provider.</p>
          : <p className="mb-3">{p.account?.submitted ? 'Our payment provider is checking your details.' : 'Not set up yet.'} You type your bank details on our payment provider&apos;s secure page; BOOOK never sees or keeps your account number. Until it is ready our Finance team pays you by bank transfer.</p>}
        {p.account && !p.account.enabled && p.account.due.length > 0 && <p className="text-sm text-gray-700 mb-3">Still needed: {p.account.due.length} detail{p.account.due.length === 1 ? '' : 's'} on the provider&apos;s page.</p>}
        <div className="flex flex-wrap gap-2">
          {!p.account?.enabled && <form action={payoutSetup}><button className={btnGold}>{p.account ? 'Finish setting up payouts' : 'Set up payouts'}</button></form>}
          {sp.setup && <form action={payoutCheck}><button className={btnLine}>Check again</button></form>}
        </div>
      </Box>
      <Box title="Payouts">
        {p.payouts.length === 0 ? <p className="text-gray-600">No payouts yet.</p> : (
          <ul className="grid gap-2">{p.payouts.map((y, i) => <li key={i} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-2">
            <span>{money(y.amount_cents)}: {STATUS[y.status] ?? y.status}{y.manual ? ' by bank transfer' : ''}</span><span className="text-sm text-gray-600">{y.sent_at ? `Sent ${day(y.sent_at)}` : `Due from ${day(y.eligible_at)}`}</span></li>)}</ul>)}
      </Box>
    </OwnerPage>
  );
}
