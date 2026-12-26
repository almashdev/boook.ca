import Link from 'next/link';
import { btn2, Card, Empty, Flash, Head, input, Table, when, words } from '@/features/portal/ui';
import { GreetingsAdmin, type GreetingList } from '@almash/kit/greetings';
import { Chips } from '@/features/portal/Chips';
import { greetingSave, rewardsAction, rewardsAdjust, rewardsTier } from '@/server/actions/staff';
import { door, requireAdmin } from '@/server/session';

type Tier = { code: string; name: string; min_points: number; occasion_pct: number; perks: string[] };
type Action = { code: string; label: string; points: number; on_off: boolean };
type Data = { settings: Record<string, unknown>; tiers: Tier[]; actions: Action[]; members: Array<{ id: string; name: string | null; email: string | null; balance: number; points_12m: number; tier: string }>;
  recent: Array<{ id: number; name: string | null; kind: string; points: number; label: string; at: string; by: string | null }> };

// BOOOK Rewards for an Admin: tiers and perks, ways to earn, members and every movement. The money rules (points per
// dollar, code value, expiry, holidays) are the `rewards` setting on Settings.
export default async function RewardsAdmin({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; view?: string }> }) {
  const staff = await requireAdmin('/admin/rewards');
  const sp = await searchParams;
  const holidays = sp.view === 'holidays';
  const chips = <Chips label="Rewards pages" items={[{ href: '/admin/rewards', label: 'Points and tiers', on: !holidays }, { href: '/admin/rewards?view=holidays', label: 'Holiday greetings', on: holidays }]} />;
  if (holidays) {
    const g = await door<GreetingList & { address: string | null }>(staff, 'admin_read', 'greetings', {});
    return (<>
      <Head title="Rewards" lead="One email on each holiday to guests who agreed to our emails." />
      {chips}<Flash sp={sp} />
      {!g.address && <Card title="Nothing is sent yet" warn><p className="text-sm">The law needs our mailing address in each email. Add it in <Link href="/admin/settings" className="underline">Settings</Link>, Partners and links.</p></Card>}
      <Card><GreetingsAdmin data={g} save={greetingSave} /></Card>
    </>);
  }
  const d = await door<Data>(staff, 'admin_read', 'rewards', {});
  const back = '/admin/rewards';
  return (<>
    <Head title="Rewards" lead="Guests earn points on the nights of completed stays and turn them into codes. Rewards discounts come out of our share, never the owner's. Points per dollar, code value, expiry and the holiday dates are the rewards setting." />
    {chips}<Flash sp={sp} />
    <Card title="Tiers and perks">{d.tiers.map((t) => <form key={t.code} action={rewardsTier} className="grid sm:grid-cols-6 gap-2 items-end border-b border-[var(--line)] py-3"><input type="hidden" name="back" value={back} /><input type="hidden" name="code" value={t.code} />
      <label className="text-xs">Name<input name="name" defaultValue={t.name} className={input} /></label>
      <label className="text-xs">Points in 12 months<input name="min_points" type="number" inputMode="decimal" min={0} defaultValue={t.min_points} disabled={t.code === 'member'} className={input} /></label>
      <label className="text-xs">Birthday and holiday %<input name="occasion_pct" type="number" inputMode="decimal" min={0} max={50} defaultValue={t.occasion_pct} className={input} /></label>
      <label className="text-xs sm:col-span-2">Perks, one a line<textarea name="perks" rows={2} defaultValue={t.perks.join('\n')} className={input} /></label>
      <div><button className={btn2}>Save the tier</button></div></form>)}</Card>
    <Card title="Ways to earn">{d.actions.map((a) => <form key={a.code} action={rewardsAction} className="flex flex-wrap gap-2 items-end py-2"><input type="hidden" name="back" value={back} /><input type="hidden" name="code" value={a.code} />
      <span className="text-sm w-60">{a.label}</span><label className="text-xs">Points<input name="points" type="number" inputMode="numeric" min={0} max={100000} defaultValue={a.points} className={input} /></label>
      <label className="text-xs flex items-center gap-1"><input type="checkbox" role="switch" className="switch" name="on" defaultChecked={a.on_off} /> On</label><button className={btn2}>Save</button></form>)}</Card>
    <Card title="Add or take points">
      <form action={rewardsAdjust} className="grid sm:grid-cols-4 gap-2 items-end"><input type="hidden" name="back" value={back} />
        <label className="text-sm">Guest email<input name="email" type="email" required className={input} /></label>
        <label className="text-sm">Points (minus to take)<input name="points" type="number" inputMode="numeric" required min={-100000} max={100000} className={input} /></label>
        <label className="text-sm">Reason (the guest reads it)<input name="reason" required minLength={5} maxLength={160} className={input} /></label>
        <div><button className={btn2}>Save</button></div></form></Card>
    <Card title="Members">{d.members.length === 0 ? <Empty>No member has points yet.</Empty> : (
      <Table head={['Guest', 'Tier', 'Earned in 12 months', 'To use']}>{d.members.map((m) => <tr key={m.id} className="border-b border-[var(--line)]"><td className="p-3">{m.name ?? m.email}</td><td className="p-3">{m.tier}</td><td className="p-3">{m.points_12m}</td><td className="p-3">{m.balance}</td></tr>)}</Table>)}</Card>
    <Card title="Latest movements">{d.recent.length === 0 ? <Empty>Nothing yet.</Empty> : (
      <ul className="text-sm divide-y divide-[var(--line)]">{d.recent.map((r) => <li key={r.id} className="py-2">{r.name}: {r.points > 0 ? '+' : ''}{r.points} ({words(r.kind)}), {r.label}{r.by ? `, by ${r.by}` : ''} <span className="text-[var(--text-2)]">{when(r.at)}</span></li>)}</ul>)}</Card>
  </>);
}
