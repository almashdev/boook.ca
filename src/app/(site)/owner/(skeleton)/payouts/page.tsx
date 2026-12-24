import { rpc } from '@/lib/db/repo';
import { Box, btnGold, day, money, Note, OwnerPage, STATUS } from '@/features/owner/ui';
import { bankSave } from '@/server/actions/owner';
import { requireOwner } from '@/server/owners';

type Bank = { holder: string; last4: string; verified: boolean } | null;
type Payouts = { payouts: Array<{ amount_cents: number; status: string; eligible_at: string; sent_at: string | null; manual: boolean; statement: string | null }> };
// The owner's bank account is kept encrypted (kit field-crypto); an Admin verifies it and approves each payout (/admin/payouts).
export default async function OwnerPayouts({ searchParams }: { searchParams: Promise<{ error?: string; setup?: string }> }) {
  const { guest, home } = await requireOwner('/owner/payouts');
  const [sp, p, bank] = await Promise.all([searchParams, rpc<Payouts>('owner_payouts', { p_session: guest.session }), rpc<Bank>('owner_bank', { p_session: guest.session })]);
  return (
    <OwnerPage title="Payouts" lead="Each sent statement is paid to your payout account a few days after it is sent." current="/owner/payouts" unread={home.unread}>
      <Note sp={sp} />
      <Box title="Your bank account">
        <p className="mb-3">{bank ? `${bank.holder}, account ending ${bank.last4}. ${bank.verified ? 'Verified: payouts go here once our Finance team approves them.' : 'Our Finance team is checking it. Until then we pay you by bank transfer.'}` : 'Not added yet. Until you add a Canadian bank account our Finance team pays you by bank transfer.'}</p>
        <form action={bankSave} className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">Name on the account<input name="holder" required minLength={2} maxLength={120} autoComplete="name" className="mt-1 w-full rounded border border-gray-300 px-3 py-2" /></label>
          <label className="text-sm">Institution number (3 digits)<input name="institution_no" required inputMode="numeric" pattern="\d{3}" className="mt-1 w-full rounded border border-gray-300 px-3 py-2" /></label>
          <label className="text-sm">Transit number (5 digits)<input name="transit_no" required inputMode="numeric" pattern="\d{5}" className="mt-1 w-full rounded border border-gray-300 px-3 py-2" /></label>
          <label className="text-sm sm:col-span-2">Account number (7 to 12 digits)<input name="account_no" required inputMode="numeric" pattern="[0-9 \-]{7,16}" autoComplete="off" className="mt-1 w-full rounded border border-gray-300 px-3 py-2" /></label>
          <div className="sm:col-span-2"><button className={btnGold}>{bank ? 'Replace bank account' : 'Save bank account'}</button></div>
        </form>
        <p className="text-sm text-gray-600 mt-3">We keep the number encrypted and show only the last four digits. A new account needs our Finance team to verify it before it is used.</p>
      </Box>
      <Box title="Payouts">
        {p.payouts.length === 0 ? <p className="text-gray-600">No payouts yet.</p> : (
          <ul className="grid gap-2">{p.payouts.map((y, i) => <li key={i} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-2">
            <span>{money(y.amount_cents)}: {STATUS[y.status] ?? y.status}{y.manual ? ' by bank transfer' : ''}</span><span className="text-sm text-gray-600">{y.sent_at ? `Sent ${day(y.sent_at)}` : `Due from ${day(y.eligible_at)}`}</span></li>)}</ul>)}
      </Box>
    </OwnerPage>
  );
}
