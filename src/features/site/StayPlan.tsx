import { DateField } from '@almash/kit/ui/date-field';
import Link from 'next/link';
import { dollars } from '@/lib/money';
import { LAST_PART, type PlanPart } from '@/lib/pay-plan';
import { clock12, day, dayRange } from '@/lib/dates';
import { dayClock } from '@/lib/clock';
import { askTimes, askWords, type Go, type ListItem, type StayNext, type StayStep } from '@/lib/stay-steps';
import { selfCheck, stayAsk, stayAskAccept, stayAskWithdraw } from '@/server/actions/guest';
import { Fold } from './Fold';

// The top of a guest's stay page: the steps, the one next thing with its button, what to have ready before arriving, and
// the changes a guest may ask for (more nights, an earlier check-in, a later check-out).
export interface Ask { id: string; kind: 'extend' | 'early_check_in' | 'late_check_out'; want_date: string | null; want_time: string | null; status: string; lines: Array<{ code: string; label: string; amount_cents: number }> | null; amount_cents: number; staff_note: string | null; asked_at: string; ends_at: string | null; auto?: boolean; /** accepted and not paid: the nights come off after this */ pay_by?: string | null; pay_hours?: number | null; /** it is paid with the last part of the stay (0279) */ last_part?: boolean }
export interface Plan { /** paid in parts (0279) */ plan?: PlanPart[] | null; due_cents?: number; balance_cents: number; credit_cents?: number; offer_token: string | null; ended_token?: string | null; asked_again?: boolean; shut?: string | null; in_time: string; out_time: string; guide: boolean; can_ask: boolean; can_ask_early: boolean; max_out: string; has_phone: boolean; has_second_contact: boolean; reviewed: boolean; asks: Ask[] }
const field = 'block w-full border border-gray-300 p-2 mt-1 text-base bg-white min-h-11';
const btn = 'btn btn--ghost rounded-none! px-4 py-2 border border-[#0A0A0A] text-sm font-medium min-h-11';
const gold = 'inline-block text-center px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11';

export function StepBar({ steps }: { steps: StayStep[] }) {
  if (!steps.length) return null;
  const at = steps.findIndex((s) => s.state === 'now'), now = steps[at];
  return (<div className="mb-3" data-testid="stay-steps">
    <p className="sm:hidden text-sm text-gray-700 mb-2">{now ? <>Step {at + 1} of {steps.length}: <strong>{now.label}</strong></> : 'Every step is done.'}</p>
    <ol className="flex gap-1">{steps.map((s) => (
      <li key={s.key} aria-current={s.state === 'now' ? 'step' : undefined} className="flex-1 min-w-0">
        <span className={`block h-1.5 ${s.state === 'done' ? 'bg-[#0A0A0A]' : s.state === 'now' ? 'bg-[#C9A84C]' : 'bg-gray-300'}`} />
        <span className={`hidden sm:block text-xs mt-1 ${s.state === 'now' ? 'font-bold text-[#0A0A0A]' : 'text-gray-600'}`}>{s.label}<span className="sr-only">{s.state === 'done' ? ', done' : s.state === 'now' ? ', now' : ', later'}</span></span>
      </li>))}</ol>
  </div>);
}

export function hrefFor(go: Go | ListItem['go'], token: string | null): string | null {
  switch (go) {
    case 'offer': return token ? `/offer/${token}` : null;
    case 'browse': return '/book';
    case 'phone': return '/account/profile';
    case 'id': return '#guest-id'; case 'arrive': return '#arrive'; case 'leave': return '#leave'; case 'review': return '#review'; case 'change': return '#change'; case 'details': return '#checkin'; case 'contact': return '#contact'; case 'deposit': return '#deposit';
    default: return null;
  }
}
export function NextCard({ next, number, token }: { next: StayNext; number: string; token: string | null }) {
  const href = hrefFor(next.go, token);
  return (<section className="bg-white border-2 border-[#0A0A0A] p-5 mb-6" aria-labelledby="next-h" data-testid="stay-next">
    <h2 id="next-h" className="text-xl font-bold">{next.title}</h2><p className="text-gray-700 mt-1">{next.body}</p>
    {next.go === 'arrive' ? <form action={selfCheck} className="mt-4"><input type="hidden" name="number" value={number} /><input type="hidden" name="step" value="in" /><button className={gold}>{next.button}</button>
        <p className="text-sm text-gray-600 mt-2">If anything is not right when you walk in, use Report a problem before you unpack: it keeps your deposit safe.</p></form>
      : href && next.button ? <p className="mt-4"><Link href={href} className={gold}>{next.button}</Link></p> : null}
  </section>);
}

export function ArrivalList({ items, token }: { items: ListItem[]; token: string | null }) {
  if (!items.length) return null;
  return (<section className="bg-white border border-gray-200 p-5 mb-3" aria-labelledby="ready-h"><h2 id="ready-h" className="text-lg font-bold mb-2">Before you arrive</h2>
    <ul className="grid gap-2 text-sm">{items.map((i) => { const href = i.done ? null : hrefFor(i.go, token); return (
      <li key={i.label} className="flex items-start gap-3"><span aria-hidden="true" className={`mt-0.5 grid place-items-center w-5 h-5 shrink-0 border text-xs ${i.done ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]' : 'border-gray-400'}`}>{i.done ? '✓' : ''}</span>
        <span>{href ? <Link href={href} className="underline">{i.label}</Link> : i.label}<span className="text-gray-600">{i.done ? ' (done)' : i.need ? ' (needed)' : ''}</span></span></li>); })}</ul></section>);
}

const ASKED: Record<string, string> = { asked: 'Sent. Our team answers here and by email.', accepted: 'Added to your stay.', declined: 'Not possible this time.', undone: 'Taken back, because it was not paid.' };

export interface ExtendQuote { nights: number; lines: Array<{ code: string; label: string; amount_cents: number }>; total_cents: number; check_out: string }
export function ChangeStay({ number, plan, checkIn, checkOut, quote, quoteError, want }: { number: string; plan: Plan; checkIn: string; checkOut: string; quote: ExtendQuote | null; quoteError: string | null; want: string | null }) {
  const open = (k: Ask['kind']) => plan.asks.some((a) => a.kind === k && (a.status === 'asked' || a.status === 'approved'));
  if (!plan.can_ask && !plan.asks.length) return null;
  const waiting = plan.asks.some((a) => a.status === 'approved');
  const { early, late } = askTimes(plan);
  return (<Fold id="change" title="Stay longer or change the time" hint="More nights, an earlier check-in or a later check-out" open={waiting || !!quote || !!quoteError || plan.asks.some((a) => a.status === 'asked')}>
    {plan.asks.length > 0 && <ul className="grid gap-3 mb-5">{plan.asks.map((a) => (
      <li key={a.id} className={`border p-3 text-sm ${a.status === 'approved' ? 'border-[#C9A84C] border-2' : 'border-gray-200'}`}>
        <p className="font-semibold">{askWords(a)}</p>
        {a.staff_note && <p className="mt-1 border-l-2 border-[#C9A84C] pl-3">BOOOK: {a.staff_note}</p>}
        {a.status === 'approved' ? <>
          {a.lines && <dl className="divide-y divide-gray-100 my-2">{a.lines.map((l) => <div key={l.code + l.label} className="py-1.5 flex justify-between gap-4"><dt>{l.label}</dt><dd className="font-medium">{l.amount_cents < 0 ? `-${dollars(-l.amount_cents, true)}` : dollars(l.amount_cents, true)}</dd></div>)}
            <div className="py-1.5 flex justify-between gap-4 font-bold"><dt>To pay</dt><dd>{dollars(a.amount_cents, true)}</dd></div></dl>}
          <p className="text-gray-700 mb-3">Yes, we can do this. Accept it{a.ends_at && ` by ${dayClock(a.ends_at)}`}{a.last_part ? `. ${LAST_PART.ask}` : ' and pay on the next page. Nothing is charged until you pay.'}{a.auto && !a.last_part && ` If the nights are not paid within ${a.pay_hours ?? 24} hours, or before your check-out time if that is sooner, they come off again and you owe nothing for them.`}</p>
          <div className="flex flex-wrap gap-2"><form action={stayAskAccept}><input type="hidden" name="number" value={number} /><input type="hidden" name="id" value={a.id} /><button className={gold}>{a.last_part ? LAST_PART.button : `Accept and pay ${dollars(a.amount_cents, true)}`}</button></form>
            <form action={stayAskWithdraw}><input type="hidden" name="number" value={number} /><input type="hidden" name="id" value={a.id} /><button className={btn}>No thank you</button></form></div></>
          : <div className="text-gray-700 mt-1">{a.pay_by ? `Added to your stay. Pay by ${dayClock(a.pay_by)}, or the nights come off again.` : a.status === 'accepted' && a.last_part ? LAST_PART.added : ASKED[a.status] ?? a.status}{a.status === 'asked' && <> <form action={stayAskWithdraw} className="inline"><input type="hidden" name="number" value={number} /><input type="hidden" name="id" value={a.id} /><button className="underline min-h-11">Take it back</button></form></>}</div>}
      </li>))}</ul>}

    {plan.can_ask && !open('extend') && <div className="mb-5"><h3 className="font-semibold">Ask to stay longer</h3>
      <p className="text-sm text-gray-700 mt-1">You are booked {dayRange(checkIn, checkOut)}. Pick your new check-out day to see the price.</p>
      <form method="get" action={`/account/stays/${number}#change`} className="flex flex-wrap gap-2 items-end mt-2">
        <label className="text-sm grow max-w-60">New check-out day<DateField name="extend" required min={checkOut} max={plan.max_out} defaultValue={want ?? ''} className={field} /></label><button className={btn}>See the price</button></form>
      {quoteError && <p role="alert" className="mt-3 border-l-4 border-red-600 p-2 text-sm">{quoteError}</p>}
      {quote && <form action={stayAsk} className="mt-3 border border-gray-200 p-3 text-sm" data-testid="extend-quote"><input type="hidden" name="number" value={number} /><input type="hidden" name="kind" value="extend" /><input type="hidden" name="check_out" value={quote.check_out} />
        <p className="font-semibold">{quote.nights} more night{quote.nights === 1 ? '' : 's'}, to {day(quote.check_out)}, check-out by {clock12(plan.out_time)}</p>
        <dl className="divide-y divide-gray-100 my-2">{quote.lines.map((l) => <div key={l.code + l.label} className="py-1.5 flex justify-between gap-4"><dt>{l.label}</dt><dd className="font-medium">{l.amount_cents < 0 ? `-${dollars(-l.amount_cents, true)}` : dollars(l.amount_cents, true)}</dd></div>)}
          <div className="py-1.5 flex justify-between gap-4 font-bold"><dt>Total for the added nights</dt><dd>{dollars(quote.total_cents, true)}</dd></div></dl>
        <label className="block mb-3">Anything we should know (optional)<input name="note" maxLength={500} className={field} /></label>
        <button className={gold}>Ask for these nights</button><p className="text-gray-600 mt-2">These nights are available right now. Most of the time you can accept and pay at once; if our team has to look first, we tell you here and by email. Nothing is charged now.</p></form>}
    </div>}

    {plan.can_ask && <div className="grid sm:grid-cols-2 gap-5">
      {plan.can_ask_early && !open('early_check_in') && early.length > 0 && <form action={stayAsk} className="grid gap-2 content-start"><h3 className="font-semibold">Ask to check in earlier</h3><input type="hidden" name="number" value={number} /><input type="hidden" name="kind" value="early_check_in" />
        <p className="text-sm text-gray-700">Check-in is from {clock12(plan.in_time)} as a rule. It depends on the guests before you.</p>
        <label className="text-sm">Arrive from<select name="time" required defaultValue="" className={field}><option value="" disabled>Pick a time</option>{early.map(([t, w]) => <option key={t} value={t}>{w}</option>)}</select></label>
        <label className="text-sm">Why (optional)<input name="note" maxLength={500} className={field} /></label><div><button className={btn}>Ask</button></div></form>}
      {!open('late_check_out') && late.length > 0 && <form action={stayAsk} className="grid gap-2 content-start"><h3 className="font-semibold">Ask to check out later</h3><input type="hidden" name="number" value={number} /><input type="hidden" name="kind" value="late_check_out" />
        <p className="text-sm text-gray-700">Check-out is by {clock12(plan.out_time)} as a rule. We tell you first if there is a price.</p>
        <label className="text-sm">Leave by<select name="time" required defaultValue="" className={field}><option value="" disabled>Pick a time</option>{late.map(([t, w]) => <option key={t} value={t}>{w}</option>)}</select></label>
        <label className="text-sm">Why (optional)<input name="note" maxLength={500} className={field} /></label><div><button className={btn}>Ask</button></div></form>}
    </div>}
  </Fold>);
}
