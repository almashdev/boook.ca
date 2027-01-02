import { rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { accountFix, termsAck } from '@/server/actions/account';

// Above every guest and owner page: the "We've updated our terms" pop-up (one tap, Accept new terms, logged; REQ-178) and the data checks
// (blocking ones first), each with its fix right here or a link to it.
type Terms = { id: number; title: string; summary: string; url: string; published_at: string } | null;
type Check = { code: string; level: 'block' | 'warn'; title: string; body: string; fix?: 'name' | 'phone'; url?: string };
const btn = 'btn btn--ghost rounded-none! px-4 py-2 border border-[#0A0A0A] text-sm font-medium min-h-11 touch-manipulation transition-transform duration-150 ease-in-out active:scale-[0.98]';
const gold = 'px-5 py-2.5 bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11 touch-manipulation transition-transform duration-150 ease-in-out active:scale-[0.98]';

export async function AccountNotices({ back }: { back: string }) {
  const g = await currentGuest();
  if (!g) return null;
  const [asked, checks] = await Promise.all([rpc<Terms>('account_terms_pending', { p_session: g.session }).catch(() => null), rpc<Check[]>('account_data_checks', { p_session: g.session }).catch(() => [])]);
  const terms = g.view ? null : asked;   // only the person can accept them
  // the owner account has its own one To do list (owner home); a stay's own page already leads with its photo ID
  const mine = (checks ?? []).filter((c) => !back.startsWith('/owner') && !['agreement', 'payout_account', 'address_region'].includes(c.code) && !(c.url && back.startsWith(c.url)));
  const sorted = mine.sort((a, b) => (a.level === b.level ? 0 : a.level === 'block' ? -1 : 1));
  if (!terms && !sorted.length) return null;
  return (<div className={sorted.length ? 'relative -mb-16 bg-[#F5F3F0] pt-24' : undefined}><div className="container mx-auto px-4 max-w-3xl">
    {terms && <div className="fixed inset-0 z-50 bg-[rgb(0_0_0/0.5)] flex items-end sm:items-center justify-center p-4 overscroll-contain" data-testid="terms-popup">
      <section role="dialog" aria-modal="true" aria-labelledby="terms-h" className="bg-white max-w-lg w-full p-6 shadow-xl">
        <h2 id="terms-h" className="text-xl font-bold mb-2">We&apos;ve updated our terms</h2>
        <p className="font-semibold">{terms.title}</p><p className="text-sm text-gray-700 mt-1 whitespace-pre-line">{terms.summary}</p>
        <p className="text-sm mt-2"><a href={terms.url} target="_blank" rel="noopener" className="underline">Read the full terms</a></p>
        <form action={termsAck} className="mt-4"><input type="hidden" name="id" value={terms.id} /><input type="hidden" name="back" value={back} /><p className="text-sm mb-3">By tapping the button you accept the updated {terms.title}.</p><button className={gold} autoFocus>Accept new terms</button></form>
      </section></div>}
    {sorted.length > 0 && <section aria-label="Things to check on your account" className="grid gap-2" data-testid="data-checks">{sorted.map((c) => (
      <div key={c.code} className={`bg-white border-l-4 ${c.level === 'block' ? 'border-red-600' : 'border-[#C9A84C]'} p-4 text-sm`}>
        <p className="font-semibold">{c.level === 'block' ? 'Needed: ' : ''}{c.title}</p><p className="text-gray-700">{c.body}</p>
        {c.fix ? <form action={accountFix} className="mt-2 flex flex-wrap gap-2 items-end"><input type="hidden" name="fix" value={c.fix} /><input type="hidden" name="back" value={back} />
          <label className="grow">{c.fix === 'name' ? 'First and last name' : 'Phone number'}<input name="value" required {...(c.fix === 'phone' ? { type: 'tel', inputMode: 'tel' as const, autoComplete: 'tel' } : { autoComplete: 'name' })} className="block w-full border border-gray-300 p-2 mt-1 text-base" /></label>
          <button className={btn}>Save</button></form>
          : c.url ? <p className="mt-2"><a href={c.url} className="underline">Fix it</a></p> : null}
      </div>))}</section>}
  </div></div>);
}
