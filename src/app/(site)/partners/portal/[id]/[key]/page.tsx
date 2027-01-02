import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { addressKey } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { Box, btnGold, btnLine, day, field, money, Note, STATUS } from '@/features/owner/ui';
import { partnerLead, partnerPayoutCheck, partnerPayoutSetup, partnerSign } from '@/server/actions/partner';
import { currentLook } from '@/server/session';
import { LookBar } from '@/features/look/LookBar';
import { clientIp, env } from '@/server/env';
import { HAND_IN, stageWords, type HandedIn } from '@/features/site/hand-in-words';
import { ORIGIN } from '@/lib/site-seo';

export const metadata = { title: 'Your partner page', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
type Portal = { id: string; name: string; code: string; status: string; guest_pct: number; owner_bounty_cents: number;
  agreement: { status: string; document: string; sha256: string; signed_at: string | null; signer_name: string | null } | null;
  referred: { leads: number; stays: number; owners: number }; commissions: Array<{ kind: string; amount_cents: number; status: string; at: string; paid: string | null }>;
  hand_in: boolean; handed: HandedIn[]; payouts_ready: boolean; view?: boolean; updates: Array<{ title: string; body: string; at: string }> };

// A referral partner's private page (a key link from their welcome email; no sign-in).
export default async function PartnerPortal({ params, searchParams }: { params: Promise<{ id: string; key: string }>; searchParams: Promise<{ error?: string; signed?: string; setup?: string; handed?: string }> }) {
  const { id, key } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[a-f0-9]{64}$/.test(key)) notFound();
  const rate = await addressKey(clientIp(await headers()), env('VISITOR_SALT') ?? 'local');
  const [sp, look, p] = await Promise.all([searchParams, currentLook(), rpc<Portal | null>('partner_portal', { p_id: id, p_key: key, p_rate_key: rate }).catch(() => null)]);
  if (!p || (p.view && look?.token !== key)) notFound();   // a link made for a look is that Admin's only
  const link = `${ORIGIN}/r/${p.code}`;
  const hidden = <><input type="hidden" name="id" value={id} /><input type="hidden" name="key" value={key} /></>;
  return (<>
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-1">Hello, {p.name.split(' ')[0]}</h1>
      <p className="text-gray-700 mb-6">Your BOOOK partner page. Keep this link to yourself.</p>
      <Note sp={sp} />
      {sp.signed && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">Signed. Thank you, your link is ready to share.</p>}
      <Box title="Your link">
        <p className="font-mono break-all bg-[#F5F3F0] p-3 mb-2">{link}</p>
        <p className="text-sm text-gray-700">Share it with guests and property owners. You earn {p.guest_pct}% of the nightly revenue of each finished stay of a guest you referred, and {money(p.owner_bounty_cents)} when an owner you referred has a first property go live.</p>
      </Box>
      <div className="grid grid-cols-3 gap-3 mb-4">{([['Referrals', p.referred.leads], ['Stays booked', p.referred.stays], ['Owners', p.referred.owners]] as Array<[string, number]>).map(([k, v]) => (
        <div key={k} className="bg-white border border-gray-200 p-4"><p className="text-sm text-gray-600">{k}</p><p className="text-2xl font-bold">{v}</p></div>))}</div>
      {p.agreement && (
        <Box title={p.agreement.status === 'signed' ? 'Your partner agreement' : 'Sign your partner agreement'}>
          <details open={p.agreement.status !== 'signed'}><summary className="cursor-pointer font-medium mb-2">{p.agreement.status === 'signed' ? `Signed ${day(p.agreement.signed_at)} by ${p.agreement.signer_name}` : 'Read the agreement'}</summary>
            <div className="whitespace-pre-wrap text-sm leading-relaxed">{p.agreement.document}</div></details>
          {p.agreement.status === 'sent' && (
            <form action={partnerSign} className="grid gap-3 mt-4">{hidden}<input type="hidden" name="sha256" value={p.agreement.sha256} />
              <label className="flex gap-2 items-start text-sm"><input type="checkbox" name="agree" required className="mt-1" /> I have read this agreement and I agree to it.</label>
              <label className="text-sm font-medium">Your full name<input name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} /></label>
              <div><button className={btnGold}>Sign the agreement</button></div></form>)}
        </Box>)}
      {(p.hand_in || p.handed.length > 0) && <Box title={HAND_IN.title} id="hand-in">
        {sp.handed && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-[#F5F3F0] p-3 text-sm">{HAND_IN.done}</p>}
        {p.hand_in && <><p className="text-sm text-gray-700 mb-3">{HAND_IN.lead} You earn {money(p.owner_bounty_cents)} when their first property goes live. A person on our team sends it to you.</p>
          <form action={partnerLead} className="grid sm:grid-cols-2 gap-3 mb-4">{hidden}
            <label className="text-sm font-medium">Name of the owner<input name="name" required minLength={2} maxLength={120} autoComplete="off" className={field} /></label>
            <label className="text-sm font-medium">City of the property<input name="city" maxLength={120} autoComplete="off" className={field} /></label>
            <label className="text-sm font-medium">Their phone number<input name="phone" type="tel" maxLength={40} autoComplete="off" className={field} /></label>
            <label className="text-sm font-medium">Their email<input name="email" type="email" maxLength={254} autoComplete="off" className={field} /></label>
            <label className="text-sm font-medium sm:col-span-2">About the property (optional)<textarea name="about" rows={2} maxLength={1000} className={field} /></label>
            <label className="flex gap-2 items-start text-sm sm:col-span-2"><input type="checkbox" name="agreed" required className="mt-1" /> {HAND_IN.agreed}</label>
            <div><button className={btnGold}>{HAND_IN.send}</button></div></form></>}
        <h3 className="font-semibold mb-2">{HAND_IN.list}</h3>
        {p.handed.length === 0 ? <p className="text-gray-600">{HAND_IN.none}</p> : <ul className="grid gap-2" data-testid="handed">{p.handed.map((h, i) => <li key={i} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-2"><span>{h.name}, {day(h.at)}</span><span>{stageWords(h, money)}</span></li>)}</ul>}
      </Box>}
      <Box title="Commissions">
        {p.commissions.length === 0 ? <p className="text-gray-600">None yet. They appear here when a referred guest checks out or a referred owner goes live.</p> : (
          <ul className="grid gap-2">{p.commissions.map((c, i) => <li key={i} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-2"><span>{c.kind === 'stay' ? "A referred guest's stay" : 'A referred owner'}, {day(c.at)}</span>
            <span>{money(c.amount_cents)}: {c.paid ? (STATUS[c.paid] ?? c.paid) : (STATUS[c.status] ?? c.status)}</span></li>)}</ul>)}
      </Box>
      <Box title="Payout account">
        <p className="mb-3">{p.payouts_ready ? 'Ready. Approved commissions are paid to the bank account you gave our payment provider.' : "Set it up once on our payment provider's secure page. BOOOK never sees your account number."}</p>
        <div className="flex flex-wrap gap-2">{!p.payouts_ready && <form action={partnerPayoutSetup}>{hidden}<button className={btnGold}>Set up payouts</button></form>}
          {sp.setup && <form action={partnerPayoutCheck}>{hidden}<button className={btnLine}>Check again</button></form>}</div>
      </Box>
      {p.updates.length > 0 && <Box title="Updates"><ul className="grid gap-2">{p.updates.map((u, i) => <li key={i}><p className="font-semibold">{u.title}</p><p className="text-sm text-gray-700">{u.body}</p><p className="text-xs text-gray-500">{day(u.at)}</p></li>)}</ul></Box>}
    </div></div>
    {p.view && look && <LookBar what={look.what} until={look.until} />}
  </>);
}
