import Link from 'next/link';
import { clock12, day } from '@/lib/dates';
import { dayClock } from '@/lib/clock';
import { dollars } from '@/lib/money';
import { stayAskAnswer } from '@/server/actions/staff';
import { Badge, btn, btn2, Card, input } from './ui';

// What a guest asked to change on a stay (more nights, an earlier check-in, a later check-out), answered here. Approving
// sends the guest the price; nothing is added until they accept, and nothing is charged by itself.
export interface StaffAsks { balance_cents: number; in_time: string; out_time: string; asks: Array<{ id: string; kind: string; want_date: string | null; want_time: string | null; note: string | null; status: string; lines: Array<{ code: string; label: string; amount_cents: number }> | null; amount_cents: number; staff_note: string | null; asked_at: string; by: string | null; free: boolean | null; ends_at: string | null; auto?: boolean; pay_by?: string | null; can_undo: boolean }> }
/** More nights that the site approved with no person (0271). */
export const byItself = (a: { auto?: boolean; status: string }): boolean => !!a.auto && (a.status === 'approved' || a.status === 'accepted');
const WORDS: Record<string, string> = { asked: 'Waiting for you', approved: 'Waiting for the guest', accepted: 'On the stay', declined: 'Declined', withdrawn: 'Taken back by the guest', undone: 'Taken back, not paid' };
export function StayAsks({ v, back, may, listingId }: { v: StaffAsks | null; back: string; may: boolean; listingId: string }) {
  if (!v) return null;
  return (<div id="asks">
    {v.balance_cents > 0 && <p role="status" className="mb-3 border-l-4 border-red-600 bg-white p-3 text-sm"><strong>{dollars(v.balance_cents, true)} is open on this stay.</strong> The guest gets reminders; you get a To do after them.</p>}
    {v.asks.length > 0 && <Card title="Changes the guest asked for"><ul className="grid gap-3">{v.asks.map((a) => (
      <li key={a.id} className="border border-gray-200 p-3 text-sm"><div className="flex flex-wrap gap-2 items-center justify-between"><strong>{a.kind === 'extend' ? `Stay longer, to ${day(a.want_date)}` : a.kind === 'early_check_in' ? `Check in from ${clock12(a.want_time)} (now ${clock12(v.in_time)})` : `Check out by ${clock12(a.want_time)} (now ${clock12(v.out_time)})`}</strong><Badge tone={a.status === 'asked' ? 'gold' : a.status === 'accepted' ? 'dark' : 'plain'}>{WORDS[a.status] ?? a.status}</Badge></div>
        <p className="text-gray-600 mt-1">Asked {dayClock(a.asked_at)}{a.by ? `, answered by ${a.by}` : byItself(a) ? ', approved by itself: the nights were available' : ''}{a.ends_at ? `. The guest can accept until ${dayClock(a.ends_at)}` : ''}{a.pay_by ? `. Not paid yet: the nights come off after ${dayClock(a.pay_by)}` : ''}</p>{a.note && <p className="mt-1 border-l-2 border-gray-300 pl-3">Guest: {a.note}</p>}{a.staff_note && <p className="mt-1 border-l-2 border-[#C9A84C] pl-3">We said: {a.staff_note}</p>}
        {a.free === false && <p role="alert" className="mt-2 font-semibold text-red-700">Some of these nights were taken since the guest asked.</p>}
        {a.lines && <dl className="divide-y divide-gray-100 mt-2 max-w-xl">{a.lines.map((l) => <div key={l.code + l.label} className="py-1 flex justify-between gap-4"><dt>{l.label}</dt><dd>{l.amount_cents < 0 ? `-${dollars(-l.amount_cents, true)}` : dollars(l.amount_cents, true)}</dd></div>)}<div className="py-1 flex justify-between gap-4 font-bold"><dt>Total</dt><dd>{dollars(a.amount_cents, true)}</dd></div></dl>}
        {may && a.status === 'asked' && <form action={stayAskAnswer} className="mt-3 grid gap-2 max-w-xl"><input type="hidden" name="ask_id" value={a.id} /><input type="hidden" name="back" value={back} />
          <label>{a.kind === 'extend' ? 'Take off the nights ($, optional)' : 'Price ($, taxes in; empty: free)'}<input name="amount" type="number" inputMode="decimal" min={0} step="0.01" className={input} /></label>
          <label>Message to the guest (needed for a no)<textarea name="note" rows={2} maxLength={500} className={input} /></label>
          <div className="flex flex-wrap gap-2"><button name="action" value="approve" className={btn}>Approve</button><button name="action" value="decline" className={btn2}>Decline</button></div></form>}
        {may && a.can_undo && <form action={stayAskAnswer} className="mt-3 flex flex-wrap gap-2 items-end"><input type="hidden" name="ask_id" value={a.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="action" value="undo" /><button className={btn2}>Not paid: take the change back</button></form>}
      </li>))}</ul></Card>}
    {may && <p className="text-sm mb-3"><Link href={`/staff/house/${listingId}`} className="underline">House guide for this place</Link></p>}
  </div>);
}
