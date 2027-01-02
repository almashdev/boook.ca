import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { dollars } from '@/lib/money';
import { rpc } from '@/lib/db/repo';
import { etransferSaid, giftUse, offerAskAgain, payAgain, signAndPay } from '@/server/actions/guest';
import { SignaturePad } from '@/features/site/SignaturePad';
import { dayClock } from '@/lib/clock';
import { dayRange, stayTimes } from '@/lib/dates';
import { eTransferSteps } from '@almash/kit/payments';
import { GIFT, SAID } from '@/lib/invoice';
import { offerMoney, payWords, planLines, type PlanPart } from '@/lib/pay-plan';
import { payProvider } from '@/server/stays';
import { settings } from '@/server/public';

export const metadata = { title: 'Your BOOOK offer', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
interface Offer { offer_token: string; status: string; expired: boolean; expires_at: string; quote: { nights: number; lines: Array<{ code: string; label: string; amount_cents: number }>; total_cents: number }; total_cents: number; deposit_cents: number;
  message: string | null; number: string; booking_status: string; check_in: string; check_out: string; in_time?: string; out_time?: string; guests: number; guest_name: string | null; signed: boolean; due_cents: number; paid: boolean; booking_token: string; agreement: string; agreement_reviewed: boolean;
  listing: { title: string; location: string; slug: string }; payments_enabled: boolean;
  next_token: string | null; shut: string | null; can_ask_again: boolean; asked_again: boolean; credit_cents: number; etransfer_said_at: string | null; plan: PlanPart[] | null; pay_now_cents: number; pay_due_cents: number; gift_cards: boolean }

// The offer page: the price line by line, the stay agreement with the house rules, and one form to sign and pay.
export default async function OfferPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; paid?: string; pay?: string; changed?: string; gift?: string }> }) {
  const { token } = await params; const sp = await searchParams;
  if (!/^[a-f0-9]{32,80}$/.test(token)) notFound();
  const o = await rpc<Offer | null>('offer_view', { p_token: token });
  if (!o) notFound();
  if (o.next_token) redirect(`/offer/${o.next_token}?changed=1`);   // an older link: the newest offer, never the old amount
  // money still open on a signed stay: the first payment, or what a change or added nights left to pay
  const live = !['cancelled', 'declined', 'completed'].includes(o.booking_status), due = o.signed && live ? o.due_cents : 0, part = due > 0 && due < o.total_cents;
  const ended = live && !o.signed && (o.expired || o.status !== 'sent'), closed = !live && !o.can_ask_again;
  // paid in parts (0279): what is asked now is the part that is next, and the stay is fine while no part is due
  const { now, done } = offerMoney({ ...o, due_cents: due }), pay = payWords(o);
  // cards off (or sent here to pay by e-Transfer): the steps instead of the card button
  const cfg = (due > 0 || !o.signed) && (sp.pay === 'etransfer' || !payProvider()) ? await settings() : null;
  const eTransfer = cfg ? { steps: eTransferSteps({ email: cfg.etransfer_email, reference: o.number, amountCents: due ? now : o.pay_now_cents })?.steps ?? null, help: cfg.contact_email } : null;
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16">
      <div className="container mx-auto px-4 max-w-3xl">
        <p className="text-sm text-gray-600 mb-1">Stay {o.number}</p>
        <h1 className="text-3xl md:text-4xl font-bold text-[#0A0A0A] mb-2">{closed ? 'This stay is closed' : ended || !live ? 'This offer has ended' : done ? 'Your stay is confirmed' : part || (o.plan && o.paid) ? `${dollars(now, true)} is ${o.plan ? 'the part to pay now' : 'left to pay'}` : o.signed && o.shut ? 'These dates are not open' : o.signed ? 'One step left: payment' : 'Your offer'}</h1>
        <p className="text-gray-700 mb-6">{o.listing.title}, {o.listing.location}. {dayRange(o.check_in, o.check_out)}, {o.quote.nights} night{o.quote.nights === 1 ? '' : 's'}, {o.guests} guest{o.guests === 1 ? '' : 's'}.{stayTimes(o.in_time, o.out_time) && ` ${stayTimes(o.in_time, o.out_time)}`}</p>
        {sp.error && <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{sp.error}</p>}
        {sp.changed && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">The offer changed after that link was sent. This is the newest one.</p>}
        {sp.gift && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm"><strong>Paid with your gift card.</strong> What this stay did not need is still on the card. Your receipt comes by email.</p>}
        {sp.paid && !done && due > 0 && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">Your payment is being confirmed. This page updates in a moment: reload it, and we will email your receipt.</p>}
        {done && live && <div role="status" className="mb-6 border-l-4 border-[#C9A84C] bg-white p-4"><p className="font-semibold">{due > 0 ? 'Signed, and every part that is due is paid. Thank you.' : 'Signed and paid. Thank you.'}</p>
          <p className="text-sm text-gray-700 mt-1">The address and how to get in arrive by email before check-in. <Link href="/account/sign-in" className="underline">Sign in to see your stay</Link> or <a href={`/api/booking-ics/${o.booking_token}`} className="underline">add it to your calendar</a>.</p></div>}
        {o.credit_cents > 0 && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm"><strong>{dollars(o.credit_cents, true)} comes back to you.</strong> A person on our team checks it and sends it.</p>}
        {!o.signed && (ended || !live) && <div role="alert" className="mb-6 border-l-4 border-red-600 bg-white p-4"><p className="font-semibold">{o.asked_again ? 'We have your request for a new offer.' : o.status === 'withdrawn' && live ? 'We took this offer back.' : 'This offer has ended.'}</p>
          <p className="text-sm mt-1">{o.asked_again ? 'It comes by email. Nothing was charged.' : `Nothing was charged.${o.shut ? ` ${o.shut}` : ''}`}</p>
          {o.asked_again ? null : o.can_ask_again ? <form action={offerAskAgain} className="mt-3"><input type="hidden" name="token" value={token} /><button className="px-6 py-3 min-h-11 bg-[#C9A84C] text-[#0A0A0A] font-bold">Ask for a new offer</button></form>
            : <p className="mt-3"><Link href={`/book/${o.listing.slug}`} className="inline-block px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold">Pick other dates</Link></p>}</div>}
        {live && !ended && !done && o.shut && <div role="alert" className="mb-6 border-l-4 border-red-600 bg-white p-4"><p className="font-semibold">{o.shut}</p><p className="text-sm mt-1">{o.signed ? 'You owe nothing for them. Reply to our email and we find you another place or other dates.' : <Link href={`/book/${o.listing.slug}`} className="underline">Pick other dates</Link>}</p></div>}

        {due > 0 && !o.shut && !eTransfer && (
          <form translate="no" action={payAgain} className="bg-white border border-[#0A0A0A] p-5 mb-6 grid gap-3">
            <h2 className="text-xl font-bold">{pay.title}</h2>
            <p className="text-sm text-gray-700">{pay.body}</p>
            <input type="hidden" name="token" value={token} />
            <button className="py-3 bg-[#0A0A0A] text-white font-medium">Pay {dollars(now, true)}</button>
          </form>)}
        <section className="bg-white border border-gray-200 p-5 mb-6" aria-labelledby="price">
          <h2 id="price" className="text-xl font-bold mb-3">The price</h2>
          {o.message && <p className="mb-3 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-3 text-sm whitespace-pre-line">{o.message}</p>}
          <dl className="text-sm divide-y divide-gray-100">
            {o.quote.lines.map((l) => <div key={l.code + l.label} className="py-2 flex justify-between gap-4"><dt>{l.label}</dt><dd className="font-medium whitespace-nowrap">{l.amount_cents < 0 ? `-${dollars(-l.amount_cents, true)}` : dollars(l.amount_cents, true)}</dd></div>)}
            <div className="py-3 flex justify-between gap-4 text-base"><dt className="font-bold">Total</dt><dd className="font-bold">{dollars(o.total_cents, true)}</dd></div>
            {part && <><div className="py-2 flex justify-between gap-4"><dt>Received</dt><dd className="font-medium">{dollars(o.total_cents - due, true)}</dd></div><div className="py-2 flex justify-between gap-4"><dt className="font-bold">Left to pay</dt><dd className="font-bold">{dollars(due, true)}</dd></div></>}
          </dl>
          {o.plan && <div className="mt-4" data-testid="pay-plan"><h3 className="font-bold">Paid in parts</h3>
            <dl className="text-sm divide-y divide-gray-100">{planLines(o.plan).map(([k, v]) => <div key={k} className="py-2 flex flex-wrap justify-between gap-x-4"><dt>{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl></div>}
          {o.deposit_cents > 0 && <p className="text-sm text-gray-700 mt-2">Damage deposit: a hold of {dollars(o.deposit_cents, true)} is placed on your card before check-in. It is not a charge and is released after check-out.</p>}
          {!o.signed && !ended && live && <p className="text-xs text-gray-500 mt-2">This offer is open until {dayClock(o.expires_at)}</p>}
        </section>

        <section className="bg-white border border-gray-200 p-5 mb-6" aria-labelledby="agreement">
          <h2 id="agreement" className="text-xl font-bold mb-3">Stay agreement and house rules</h2>
          <div className="max-h-80 overflow-y-auto border border-gray-200 p-4 text-sm whitespace-pre-line leading-relaxed" tabIndex={0}>{o.agreement}</div>
        </section>

        {!o.signed && !ended && live && !o.shut && (
          <form translate="no" action={signAndPay} className="bg-white border border-[#0A0A0A] p-5 grid gap-3">
            <h2 className="text-xl font-bold">Sign and pay</h2>
            <input type="hidden" name="token" value={token} />
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" required className="mt-1" /><span>I have read and agree to the stay agreement and the house rules above.</span></label>
            <label className="text-sm font-medium" htmlFor="sig">Your full name</label>
            <input id="sig" name="name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={o.guest_name ?? ''} className="border border-gray-300 p-3 text-base" />
            <SignaturePad />
            <button className="py-3 bg-[#0A0A0A] text-white font-medium">Sign and pay {dollars(o.pay_now_cents, true)}</button>
            <p className="text-xs text-gray-500">You pay on our payment provider&apos;s secure page. We never see your card number.</p>
          </form>)}
        {due > 0 && !o.shut && eTransfer && (
          <section className="bg-white border border-[#0A0A0A] p-5 grid gap-3" data-testid="etransfer" aria-labelledby="etransfer-h">
            <h2 id="etransfer-h" className="text-xl font-bold">Pay by Interac e-Transfer</h2>
            <p className="text-sm text-gray-700">{o.plan ? pay.body : part ? 'Send the amount left with your stay number as the message. We email your receipt when it arrives.' : 'Card payments are paused for a short while. Your agreement is signed and the dates are held for you while the payment arrives.'}</p>
            {eTransfer.steps ? <ol className="list-decimal pl-5 text-sm grid gap-1">{eTransfer.steps.map((x) => <li key={x}>{x}</li>)}</ol>
              : <p className="text-sm">Write to <a className="underline" href={`mailto:${eTransfer.help}`}>{eTransfer.help}</a> with {o.number} and we will send you a way to pay. Nothing has been charged.</p>}
            {eTransfer.steps && (o.etransfer_said_at ? <p className="text-sm font-medium" role="status">{SAID}</p>
              : <form action={etransferSaid}><input type="hidden" name="token" value={token} /><button className="px-6 py-3 min-h-11 bg-[#0A0A0A] text-white font-medium">I sent the e-Transfer</button></form>)}
          </section>)}
        {due > 0 && !o.shut && o.gift_cards && (
          <form id="gift" translate="no" action={giftUse} className="bg-white border border-gray-200 p-5 mt-6 grid gap-3 scroll-mt-28" data-testid="gift-use">
            <h2 className="text-xl font-bold">{GIFT.use}</h2>
            <p className="text-sm text-gray-700">{GIFT.useHint}</p>
            <input type="hidden" name="token" value={token} />
            <label className="text-sm font-medium">Code<input name="code" required maxLength={30} autoComplete="off" autoCapitalize="characters" placeholder="GIFT-XXXX-XXXX-XXXX" className="block w-full border border-gray-300 p-3 mt-1 text-base" /></label>
            <button className="py-3 min-h-11 border border-[#0A0A0A] font-medium">Pay with the gift card</button>
          </form>)}
      </div>
    </div>
  );
}
