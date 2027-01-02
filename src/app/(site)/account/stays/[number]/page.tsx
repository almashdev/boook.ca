import { stop } from '@almash/kit/time';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { dollars } from '@/lib/money';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { askCancel, checkinPick, secondContact } from '@/server/actions/guest';
import { requireGuest } from '@/server/guest';
import { STATUS_WORDS } from '@/features/site/stay-words';
import { dayClock, untilCheckIn } from '@/lib/clock';
import { torontoToday } from '@/lib/toronto-day';
import { clock12, day, dayRange } from '@/lib/dates';
import { arrivalList, stayNext, staySteps, stayFacts } from '@/lib/stay-steps';
import { planLines } from '@/lib/pay-plan';
import { ArrivalList, ChangeStay, NextCard, StepBar, type ExtendQuote, type Plan } from '@/features/site/StayPlan';
import { DrawnSignature } from '@/features/site/DrawnSignature';
import { Fold } from '@/features/site/Fold';
import { OwedList } from '@/features/site/OwedList';
import { owedFor } from '@/server/owed';
import { StayExtras, StayTalk, type StayMore, type StayOps } from '@/features/site/StayExtras';
import { SaidOnce } from '@almash/kit/ui/said';

export const metadata = { title: 'Your stay', robots: { index: false, follow: false } };
interface Stay { number: string; status: string; check_in: string; check_out: string; guests: number; token: string | null; total_cents: number; paid_cents: number; signed_at: string | null; paid_at: string | null; staff_reply: string | null;
  secondary_contact: { name: string; phone: string | null } | null; listing: { title: string; location: string; slug: string; house_rules: string | null; check_in_time: string; check_out_time: string };
  offer: { token: string; status: string; quote: { lines: Array<{ code: string; label: string; amount_cents: number }> }; total_cents: number; deposit_cents: number } | null;
  agreement: { signed_at: string; signer_name: string; document: string; drawn_png: string | null } | null; payments: Array<{ kind: string; method: string; amount_cents: number; status: string; at: string }>; deposit_invoices: Array<{ number: string; token: string | null; cents: number; taken: boolean }>;
  cancel: { days_before: number; refund_pct: number; refund_cents: number; paid_cents: number; credit_cents?: number }; cancel_asked: boolean;
  checkin: { address: string | null; access_code: string | null; access_notes: string | null; check_in_time: string; check_out_time: string } | null; checkin_opens_at: string }
const KIND: Record<string, string> = { stay: 'Payment', extra: 'Extra charge', refund: 'Refund', deposit_hold: 'Damage deposit hold', tip: 'Tip for the team' };
const at = (iso: string) => dayClock(iso);
type Checkin = { settings: { enabled: boolean; interval_days: number }; visits: Array<{ id: string; seq: number; status: string; due_on: string; slot_at: string | null; done_at: string | null }>;
  next: { id: string; seq: number; status: string; due_on: string; slot_at: string | null; slots: string[] } | null };

// One stay for its guest: the steps and the one next thing first, then what is needed now, then the rest closed until
// asked for. The address and the way in appear here only for a signed, paid stay inside the check-in window; they are
// never kept on the device.
export default async function StayPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ error?: string; ok?: string; asked?: string; extend?: string; reported?: string; reviewed?: string; google?: string; sent?: string; answered?: string; photos?: string; tipped?: string; paid?: string; held?: string }> }) {
  const { number } = await params; const sp = await searchParams;
  if (!/^BK-\d{4,9}$/.test(number)) notFound();
  const g = await requireGuest(`/account/stays/${number}`);
  const me = { p_session: g.session, p_number: number };
  const [s, ops, more, plan, owed] = await Promise.all([rpc<Stay | null>('account_stay', me), rpc<StayOps | null>('account_stay_ops', me).catch(() => null), rpc<StayMore | null>('account_stay_more', me).catch(() => null), rpc<Plan | null>('account_stay_plan', me).catch(() => null), owedFor(g.session, number)]);
  const ci = ['confirmed', 'checked_in'].includes(s?.status ?? '') ? await rpc<Checkin | null>('account_checkin', me).catch(() => null) : null;
  if (!s) notFound();
  const want = plan?.can_ask && /^\d{4}-\d{2}-\d{2}$/.test(sp.extend ?? '') ? sp.extend! : null;
  const q = want ? await rpc<ExtendQuote>('account_extend_quote', { ...me, p_out: want }).then((quote) => ({ quote, error: null }), (e) => { if (e instanceof DbRefusal) return { quote: null, error: e.message }; throw e; }) : { quote: null, error: null };
  const open = ['requested', 'needs_info', 'offered', 'accepted', 'confirmed'].includes(s.status);
  const token = plan?.offer_token ?? s.offer?.token ?? plan?.ended_token ?? null;
  const late = new Date(s.checkin_opens_at) <= new Date();   // the day has come; an open step (the ID, a balance) still holds the details back
  const credit = plan?.credit_cents ?? 0;
  const facts = stayFacts(s, ops, more, plan, at(s.checkin_opens_at), torontoToday());
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">
      <p className="text-sm mb-2"><Link href="/account" className="underline">Your stays</Link> / {s.number}</p>
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-1">{s.listing.title}</h1>
      <p className="text-gray-700 mb-1">{s.listing.location}. {dayRange(s.check_in, s.check_out)}, {s.guests} guest{s.guests === 1 ? '' : 's'}.</p>
      <p className="font-semibold mb-4">{STATUS_WORDS[s.status] ?? s.status}</p>
      {sp.error && <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{sp.error}</p>}
      {sp.ok && <SaidOnce text="Saved." params={['ok']} />}
      {sp.asked && <SaidOnce text={sp.asked === 'yes' ? 'The nights are available. Accept them below, then pay on the next page.' : 'Sent. Our team answers here and by email.'} params={['asked']} />}
      <StepBar steps={staySteps(facts)} />
      {sp.paid && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">Thank you. A payment can take a minute to show here. Please do not pay twice: we email you when it is in.</p>}
      <OwedList rows={owed} back={`/account/stays/${s.number}`} />
      {credit > 0 && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm"><strong>{dollars(credit, true)} comes back to you.</strong> The price went down after you paid. A person on our team checks it and sends it, and we email you then.</p>}
      {/* the row above has the Pay button, so the next thing does not repeat it */}
      <NextCard next={((n) => (n.go === 'offer' && owed.length > 0 ? { ...n, button: null } : n))(stayNext(facts))} number={s.number} token={token} />

      {['confirmed', 'checked_in'].includes(s.status) && (
        <section id="checkin" className="bg-white border border-gray-200 p-5 mb-3 scroll-mt-28" aria-labelledby="checkin-h" data-guide="stay-checkin"><h2 id="checkin-h" className="text-lg font-bold mb-2">Check-in details</h2>
          {s.checkin ? (
            <dl className="text-sm divide-y divide-gray-100" data-private="checkin">
              {([['Address', s.checkin.address], ['Access code', s.checkin.access_code], ['Getting in', s.checkin.access_notes], ['Check-in from', clock12(s.checkin.check_in_time)], ['Check-out by', clock12(s.checkin.check_out_time)]] as Array<[string, string | null]>)
                .filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-gray-600">{k}</dt><dd className="font-medium text-right whitespace-pre-line">{v}</dd></div>)}
            </dl>) : <p className="text-sm text-gray-700">The address and how to get in appear here and arrive by email {late ? 'once the steps above are done.' : <>from {at(s.checkin_opens_at)}</>}<br />Check-in from {clock12(facts.in_time)}, check-out by {clock12(facts.out_time)}</p>}
          <p className="text-sm mt-3 flex flex-wrap gap-x-5 gap-y-2">{plan?.guide && <Link href={`/account/stays/${s.number}/guide`} className="underline font-semibold">Open the house guide (wifi, heating, garbage day)</Link>}{s.token && <a href={`/api/booking-ics/${s.token}`} className="underline">Add the stay to my calendar</a>}</p>
        </section>)}
      {plan && <ArrivalList items={arrivalList(facts, plan)} token={token} />}

      <StayExtras lastDay={facts.last_day} number={s.number} ops={ops} more={more} sp={sp} />
      {plan && !['checked_out', 'completed'].includes(s.status) && <ChangeStay number={s.number} plan={plan} checkIn={s.check_in} checkOut={s.check_out} quote={q.quote} quoteError={q.error} want={want} />}

      {ci && ci.visits.length > 0 && (
        <Fold id="visits" title="Monthly check-in" hint={ci.next?.slot_at ? `Booked: ${at(ci.next.slot_at)}` : ci.next ? `Due around ${day(ci.next.due_on)}` : undefined} open={!!ci.next && !ci.next.slot_at && ci.next.slots.length > 0} guide="stay-checkin-visit">
          <p className="text-sm text-gray-700 mb-3">You are with us a while, so our team looks in about every {ci.settings.interval_days} days to check all is well and fix anything that needs it. It takes about 15 minutes and costs nothing.</p>
          {ci.next && (ci.next.slot_at
            ? <p className="text-sm mb-3"><strong>Booked:</strong> {at(ci.next.slot_at)} (you can change it below)</p>
            : <p className="text-sm mb-3">Your next check-in is due around {day(ci.next.due_on)}. Pick a time that suits you.</p>)}
          {ci.next && ci.next.slots.length > 0 && <form action={checkinPick} className="flex flex-wrap gap-2 items-end"><input type="hidden" name="number" value={s.number} /><input type="hidden" name="visit" value={ci.next.id} />
            <label className="text-sm" htmlFor="ci-at">A time<select id="ci-at" name="at" defaultValue={ci.next.slot_at ?? ci.next.slots[0]} className="block border border-gray-300 p-2 text-base min-h-11">{ci.next.slots.map((t) => <option key={t} value={t}>{at(t)}</option>)}</select></label>
            <button className="px-4 py-2 min-h-11 bg-[#0A0A0A] text-white text-sm font-medium">{ci.next.slot_at ? 'Change the time' : 'Book this time'}</button></form>}
          {ci.next && ci.next.slots.length === 0 && <p className="text-sm text-gray-700">Times open five days before the visit is due. Reply to our email if you would like another day.</p>}
          {ci.visits.some((v) => v.status === 'done') && <p className="text-sm text-gray-600 mt-3">Done: {stop(ci.visits.filter((v) => v.status === 'done').map((v) => at(v.done_at!)).join(', '))}</p>}
        </Fold>)}
      <StayTalk lastDay={facts.last_day} number={s.number} status={s.status} more={more} sp={sp} />

      {s.offer && <Fold id="payments" title="Price and payments" hint={`Total ${dollars(s.offer.total_cents, true)}, received ${dollars(s.paid_cents, true)}`} guide="stay-payments">
        <dl className="text-sm divide-y divide-gray-100">{s.offer.quote.lines.map((l) => <div key={l.code + l.label} className="py-2 flex justify-between gap-4"><dt>{l.label}</dt><dd className="font-medium">{l.amount_cents < 0 ? `-${dollars(-l.amount_cents, true)}` : dollars(l.amount_cents, true)}</dd></div>)}
          <div className="py-2 flex justify-between gap-4"><dt className="font-bold">Total</dt><dd className="font-bold">{dollars(s.offer.total_cents, true)}</dd></div>
          <div className="py-2 flex justify-between gap-4"><dt>Received</dt><dd className="font-medium">{dollars(s.paid_cents, true)}</dd></div>
          {facts.balance_cents > 0 && <div className="py-2 flex justify-between gap-4"><dt className="font-bold">Left to pay</dt><dd className="font-bold">{dollars(facts.balance_cents, true)}</dd></div>}
          {planLines(plan?.plan).map(([k, v]) => <div key={k} className="py-2 flex flex-wrap justify-between gap-x-4"><dt>{k}</dt><dd className="font-medium">{v}</dd></div>)}
          {credit > 0 && <div className="py-2 flex justify-between gap-4"><dt className="font-bold">Coming back to you</dt><dd className="font-bold">{dollars(credit, true)}</dd></div>}</dl>
        {s.payments.length > 0 && <><h3 className="font-semibold mt-4 mb-1">Payments</h3><ul className="text-sm divide-y divide-gray-100">{s.payments.map((p) => <li key={p.at + p.kind} className="py-2 flex justify-between gap-4"><span>{KIND[p.kind] ?? p.kind}, {at(p.at)}{p.status !== 'succeeded' ? `, ${p.status}` : ''}</span><span className="font-medium">{p.kind === 'refund' ? '-' : ''}{dollars(p.amount_cents, true)}</span></li>)}</ul></>}
        {s.deposit_invoices.map((x) => <p key={x.number} className="mt-3 text-sm" data-testid="deposit-invoice">{x.taken ? `We took ${dollars(x.cents, true)} of your deposit for ` : `We use ${dollars(x.cents, true)} of your deposit for `}{x.token ? <Link href={`/invoice/${x.token}`} className="underline">invoice {x.number}</Link> : `invoice ${x.number}`}.</p>)}
        {s.payments.some((p) => p.status === 'succeeded' && p.kind !== 'deposit_hold') && <p className="mt-3 text-sm"><a href={`/account/stays/${s.number}/receipt`} className="underline">Download my receipt (PDF)</a></p>}
      </Fold>}

      {s.agreement && <Fold id="agreement" title="Your signed agreement" hint={`Signed by ${s.agreement.signer_name} on ${at(s.agreement.signed_at)}`}>
        <p className="text-sm mb-3"><a href={`/account/stays/${s.number}/agreement`} className="underline">Download it (PDF)</a></p>
        <div className="border border-gray-200 p-4 text-sm whitespace-pre-line leading-relaxed max-h-96 overflow-y-auto" tabIndex={0}>{s.agreement.document}</div>
        <DrawnSignature png={s.agreement.drawn_png} name={s.agreement.signer_name} on={at(s.agreement.signed_at)} /></Fold>}

      {open && <Fold id="contact" title="A second contact" hint={s.secondary_contact?.name ? s.secondary_contact.name : 'Someone we may call if we cannot reach you'}>
        <p className="text-sm text-gray-600 mb-3">Someone we may call about this stay if we cannot reach you. Optional.</p>
        <form action={secondContact} className="grid sm:grid-cols-3 gap-2 items-end"><input type="hidden" name="number" value={s.number} />
          <label className="text-sm" htmlFor="sc-name">Name<input id="sc-name" name="name" defaultValue={s.secondary_contact?.name ?? ''} maxLength={120} className="block w-full border border-gray-300 p-2 mt-1 text-base" /></label>
          <label className="text-sm" htmlFor="sc-phone">Phone<input id="sc-phone" name="phone" type="tel" defaultValue={s.secondary_contact?.phone ?? ''} className="block w-full border border-gray-300 p-2 mt-1 text-base" /></label>
          <button className="px-4 py-2 min-h-11 border border-[#0A0A0A] text-sm font-medium">Save</button></form></Fold>}

      {open && <Fold id="cancel" title="Cancel this stay" hint={s.cancel_asked ? 'We have your request' : undefined}>
        {s.cancel_asked ? <p className="text-sm">We have your request to cancel. A person on our team will confirm it by email.</p> : (<>
          <p className="text-sm text-gray-700 mb-3">{s.paid_cents > 0 ? `${untilCheckIn(s.cancel.days_before)}. By the cancellation rule in your agreement, ${s.cancel.refund_pct}% of the stay total comes back to you${s.cancel.credit_cents ? `, and ${dollars(s.cancel.credit_cents, true)} because the price went down` : ''}: ${dollars(s.cancel.refund_cents, true)}.` : 'Nothing has been charged. Cancelling is free.'}</p>
          <form action={askCancel} className="grid gap-2"><input type="hidden" name="number" value={s.number} />
            <label className="text-sm" htmlFor="reason">Reason (optional)<input id="reason" name="reason" maxLength={300} className="block w-full border border-gray-300 p-2 mt-1 text-base" /></label>
            <div><button className="px-4 py-2 min-h-11 border border-red-600 text-red-700 text-sm font-medium">Ask to cancel</button></div></form></>)}
      </Fold>}
    </div></div>
  );
}
