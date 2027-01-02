import { DateField } from '@almash/kit/ui/date-field';
import Link from 'next/link';
import { rpc } from '@/lib/db/repo';
import { dollars } from '@/lib/money';
import { torontoDay as day, torontoToday } from '@/lib/toronto-day';
import { rewardsBirthday, rewardsCancel, rewardsRedeem } from '@/server/actions/guest';
import { day as calendarDate } from '@/lib/dates';
import { requireGuest } from '@/server/guest';

export const metadata = { title: 'Your rewards', robots: { index: false, follow: false } };
type Tier = { code: string; name: string; min_points: number; perks: string[]; occasion_pct: number };
type Data = { on: boolean; balance: number; points_12m: number; tier: Tier; next: { name: string; needs: number } | null; ladder: Tier[]; ways: Array<{ label: string; points: number }>;
  rules: { points_per_dollar: number; cents_per_100: number; min_redeem: number; code_days: number; expire_months: number }; birthday: string | null;
  codes: Array<{ code: string; value_cents: number; kind: string; status: string; expires_at: string }>; history: Array<{ kind: string; points: number; label: string; at: string }> };
const birthday = (iso: string) => calendarDate(iso).replace(/, \d{4}$/, '');
const n = (v: number) => v.toLocaleString('en-CA');
const CODE: Record<string, string> = { open: 'Ready to use', used: 'Used on a stay', ended: 'Ended, points given back', cancelled: 'Given back' };
const btn = 'btn btn--ghost rounded-none! px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white';

// The guest's BOOOK Rewards: balance, tier and what is next, codes, the birthday, and every point in and out.
export default async function MyRewards({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; code?: string }> }) {
  const g = await requireGuest('/account/rewards');
  const sp = await searchParams;
  const d = await rpc<Data>('account_rewards', { p_session: g.session });
  const most = Math.floor(d.balance / 100) * 100;
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">
      <p className="mb-2"><Link href="/account" className="underline text-sm">Your stays</Link></p>
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-1">Your rewards</h1>
      <p className="text-gray-700 mb-6">Points on every stay, money off the next one. <Link href="/rewards" className="underline">How BOOOK Rewards works</Link>.</p>
      {sp.error && <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{sp.error}</p>}
      {sp.code && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">Your code is <strong>{sp.code}</strong>. Write it in the message of your next stay request. We emailed it to you too.</p>}
      {!d.on && <p className="mb-4 bg-white border border-gray-200 p-3 text-sm">BOOOK Rewards is paused for now. Your points are kept.</p>}
      <section className="bg-white border border-gray-200 p-4 grid sm:grid-cols-3 gap-4 mb-4">
        <div><p className="text-sm text-gray-600">Points to use</p><p className="text-3xl font-bold">{n(d.balance)}</p><p className="text-xs text-gray-600">Worth {dollars(Math.floor(d.balance / 100) * d.rules.cents_per_100)}</p></div>
        <div><p className="text-sm text-gray-600">Your tier</p><p className="text-3xl font-bold">{d.tier.name}</p><p className="text-xs text-gray-600">{n(d.points_12m)} points earned in 12 months</p></div>
        <div><p className="text-sm text-gray-600">Next</p><p className="text-lg font-semibold">{d.next ? `${n(d.next.needs)} points to ${d.next.name}` : 'You are at the top tier'}</p></div>
        {d.tier.perks.length > 0 && <ul className="sm:col-span-3 list-disc pl-6 text-sm text-gray-700">{d.tier.perks.map((p) => <li key={p}>{p}</li>)}</ul>}
      </section>
      <section className="bg-white border border-gray-200 p-4 mb-4">
        <h2 className="text-xl font-semibold mb-2">Use your points</h2>
        {d.balance < d.rules.min_redeem ? <p className="text-sm text-gray-700">From {n(d.rules.min_redeem)} points you can make a code: 100 points are {dollars(d.rules.cents_per_100)}.</p> : (
          <form action={rewardsRedeem} className="flex flex-wrap gap-2 items-end">
            <label className="text-sm">Points to use<input name="points" type="number" inputMode="numeric" min={d.rules.min_redeem} max={most} step={100} defaultValue={most} required className="block border border-gray-300 p-2 mt-1" /></label>
            <button className="px-4 py-2 bg-[#C9A84C] text-[#0A0A0A] font-bold text-sm">Make my code</button>
            <p className="text-xs text-gray-600 w-full">The code lasts {d.rules.code_days} days and comes off the nights of one stay. An unused code gives its points back.</p></form>)}
        {d.codes.length > 0 && <ul className="mt-3 divide-y divide-gray-200 text-sm">{d.codes.map((c) => <li key={c.code} className="py-2 flex flex-wrap justify-between gap-2 items-center">
          <span><strong>{c.code}</strong>, {dollars(c.value_cents)} {c.kind === 'credit' ? '(yearly credit)' : ''}: {CODE[c.status] ?? c.status}{c.status === 'open' ? `, until ${day(c.expires_at)}` : ''}</span>
          {c.status === 'open' && c.kind === 'points' && <form action={rewardsCancel}><input type="hidden" name="code" value={c.code} /><button className={btn}>Give it back for the points</button></form>}</li>)}</ul>}
      </section>
      <section className="bg-white border border-gray-200 p-4 mb-4">
        <h2 className="text-xl font-semibold mb-2">Your birthday</h2>
        {d.birthday ? <p className="text-sm text-gray-700">On file: {birthday(d.birthday)}. You get birthday points on the day{d.ladder.some((t) => t.occasion_pct > 0) ? ', and from Platinum a discount on a stay over your birthday' : ''}.</p> : (
          <form action={rewardsBirthday} className="flex flex-wrap gap-2 items-end"><label className="text-sm">Date of birth<DateField name="birthday" max={torontoToday()} required className="block border border-gray-300 p-2 mt-1" /></label><button className={btn}>Save my birthday</button>
            <p className="text-xs text-gray-600 w-full">Used only for your birthday points and savings. It can be set once.</p></form>)}
      </section>
      <section className="bg-white border border-gray-200 p-4">
        <h2 className="text-xl font-semibold mb-2">Points in and out</h2>
        {d.history.length === 0 ? <p className="text-sm text-gray-700">Your points arrive after your first completed stay.</p> : (
          <ul className="divide-y divide-gray-200 text-sm">{d.history.map((h, i) => <li key={i} className="py-2 flex justify-between gap-3"><span>{h.label} <span className="text-gray-500">{day(h.at)}</span></span><span className={h.points > 0 ? 'font-semibold' : ''}>{h.points > 0 ? '+' : ''}{n(h.points)}</span></li>)}</ul>)}
        <p className="text-xs text-gray-600 mt-2">Points end {d.rules.expire_months} months after your last stay or code. We email you a month before.</p>
      </section>
    </div></div>
  );
}
