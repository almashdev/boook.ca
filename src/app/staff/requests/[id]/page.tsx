import { stop } from '@almash/kit/time';
import { torontoTomorrow } from '@/lib/toronto-day';
import Image from 'next/image';
import Link from 'next/link';
import { mayDo, priceRole } from '@/server/mobile/staff/actions';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, statusTone, when, words } from '@/features/portal/ui';
import { dollars, nightsBetween } from '@/lib/money';
import { planLines, type PlanPart } from '@/lib/pay-plan';
import { PersonHistory } from '@/features/staff/PersonHistory';
import { LeadEmailBox } from '@almash/kit/ui/lead-email-box';
import '@almash/kit/ui/lead-email.css';
import { canPutRight } from '@/lib/pay-fix';
import { bookingNote, bookingStatus, creditSet, emailGuest, etransferDeclined, payLink, payPlanMove, payPlanRemove, payPlanSet, paymentFix, checkIn, checkOut, claimAdd, claimSend, claimSettle, depositRelease, idReview, offerWithdraw, paymentManual, refund, signPaper, stayCancel, stayMove, bufferOverride } from '@/server/actions/staff';
import { OfferForm } from '@/features/portal/OfferForm';
import { StaffDataChecks } from '@/features/portal/DataChecks';
import { PersonOnly } from '@/features/portal/PersonOnly';
import { phoneWords } from '@/lib/phone';
import { CALL_FIRST } from '@/features/leads/words';
import { untilCheckIn } from '@/lib/clock';
import { door, requireStaff } from '@/server/session';
import { PriceChange, type PriceChanged } from '@/features/portal/PriceChange';
import { GoodToGo, type ReadyLine } from '@almash/kit/ready';
import { HoldWaits, type Blocker } from '@/features/portal/HoldWaits';
import { StayAsks, type StaffAsks } from '@/features/portal/StayAsks';
import { StepTimes, type Steps } from '@/features/staff/StepTimes';
import { StaffCharges } from '@/features/charges/StaffCharges';
import { day, dayRange } from '@/lib/dates';

type Line = { code: string; label: string; amount_cents: number };
const KIND: Record<string, string> = { stay: 'Payment', extra: 'Extra charge', refund: 'Refund', deposit_hold: 'Deposit hold' };
const amount = (c: number) => (c < 0 ? `-${dollars(-c, true)}` : dollars(c, true));
type Detail = { data_checks?: unknown; book_choice?: 'instant' | 'request' | null; book_choice_note?: string | null; id: string; number: string; status: string; check_in: string; check_out: string; guests: number; purpose: string | null; message: string | null; placed_at: string; answered_at: string | null; estimate_cents: number; staff_reply: string | null;
  listing: { id: string; slug: string; title: string; max_guests: number }; customer: { id: string; name: string | null; email: string | null; phone: string | null; kind: string }; lead_id: string | null; call_first?: boolean;
  conflicts: Array<{ kind: string; label: string; from: string; to: string; status?: string; id: string }>;
  source: string; total_cents: number | null; signed_at: string | null; paid_at: string | null; paid_cents: number; cancel_reason: string | null; secondary_contact: { name: string; phone: string | null } | null; role: string; etransfer_said: { amount_cents: number; at: string } | null;
  quote: { lines: Line[]; total_cents: number; deposit_cents: number } | null; cancel: { days_before: number; refund_pct: number; refund_cents: number; paid_cents: number; credit_cents: number }; checkin_open: boolean;
  ops: Ops; balance_cents: number; price_credit_cents: number; plan: PlanPart[] | null; plan_min_nights: number; price_changes: PriceChanged[];
  offers: Array<{ id: string; status: string; total_cents: number; deposit_cents: number; sent_at: string; expires_at: string; token: string; lines: Line[]; by: string | null }>;
  signature: { signer_name: string; signed_at: string; method: string; sha256: string; version: string } | null;
  payments: Array<{ id: string; kind: string; method: string; amount_cents: number; captured_cents: number; status: string; provider: string; note: string | null; at: string; by: string | null }>; deposit_invoices: Array<{ id: string; number: string; cents: number; taken: boolean }>; notes: Array<{ at: string; body: string; author: string | null; via: string }> };
type Ops = { ready: ReadyLine[] | null; hold_waits: Blocker[] | null; id_fixes: Array<{ code: string; label: string; say: string }> | null; rewards: { tier: string; balance: number; perks: string[]; occasion: { pct: number; tier: string; why: string } | null; codes: string[] } | null; sales: { id: string; name: string } | null; helped: string[]; person_only: boolean | null; sales_people: Array<{ id: string; name: string }>; turnover: { id: string; status: string; due_at: string; damage_found: boolean; notes: string | null; assignee: string | null; photos: Array<{ id: string; kind: string }> } | null;
  charges: Array<{ id: string; kind: string; amount_cents: number | null; reason: string; status: string; at: string; mine: boolean; by: string | null; decided_by: string | null; note: string | null }>;
  hold_cents: number | null; capture_limit_cents: number; guest_id: { status: string; from: string | null; reason: string | null; submitted_at: string; reviewed_at: string | null; by: string | null; files: string[] } | null; claims: Array<{ id: string; amount_cents: number; reason: string; status: string; outside_ref: string | null; reply: string | null; paid_cents: number | null; paid_ref: string | null; mine: boolean; by: string | null; at: string; sent_at: string | null }>;
  issues: Array<{ id: string; label: string; urgent: boolean; status: string; at: string }>; id_required: boolean; steps: Steps | null; buffer: { reason: string; at: string; by: string | null } | null };
const NEXT: Record<string, Array<[string, string]>> = { requested: [['confirmed', 'Confirm the dates'], ['needs_info', 'Ask the guest a question'], ['declined', 'Decline'], ['cancelled', 'Cancel']],
  needs_info: [['confirmed', 'Confirm the dates'], ['requested', 'Back to new'], ['declined', 'Decline'], ['cancelled', 'Cancel']], offered: [['needs_info', 'Ask the guest a question'], ['declined', 'Decline']], checked_out: [['completed', 'Close the stay']] };

export default async function RequestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/requests/${id}`);
  const r = await door<Detail | null>(staff, 'staff_read', 'stay', { id });
  if (!r) notFound();
  const back = `/staff/requests/${r.id}`;
  const movable = ['offered', 'accepted', 'confirmed'].includes(r.status) && r.source !== 'owner' && ['admin', 'operations', 'guest_support'].includes(r.role);
  const places = movable ? (await door<Array<{ id: string; title: string; category: string; status: string; is_sample: boolean; city: string | null }>>(staff, 'staff_read', 'listings')).filter((l) => l.category === 'property' && l.status === 'live' && !l.is_sample && l.id !== r.listing.id) : [];
  const asks = await door<StaffAsks | null>(staff, 'staff_read', 'stay_asks', { id }).catch(() => null);
  const current = r.offers.find((o) => o.status === (r.signed_at ? 'accepted' : 'sent'));
  // before the signature there is no money card: the parts are set under the offer, so the agreement the guest signs has them
  const moneyCard = !!r.signature || r.payments.length > 0 || ['accepted', 'confirmed', 'checked_in', 'checked_out'].includes(r.status);
  const parts = <>
    {r.plan && <div className="mb-4 text-sm max-w-xl" data-testid="pay-plan"><h3 className="font-semibold">Paid in parts</h3>
      <ul className="divide-y divide-gray-100">{r.plan.map((x, i) => { const [k, v] = planLines([x])[0]!; return <li key={x.n} className="py-2 flex flex-wrap items-center justify-between gap-2"><span>{i + 1}. {k}</span><strong>{v}</strong>
        {mayDo(r.role, 'pay_plan_move') && x.n > 1 && x.open_cents > 0 && <details className="w-full"><summary className="underline cursor-pointer">Another day</summary><form action={payPlanMove} className="flex flex-wrap gap-2 items-end mt-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="n" value={x.n} /><input type="hidden" name="back" value={back} />
          <label>Due on<input name="due_on" type="date" required defaultValue={x.due_on} max={r.check_out} className={input} /></label><button className={btn2}>Save the day</button></form></details>}</li>; })}</ul></div>}
    {(r.balance_cents > 0 || (r.status === 'offered' && !r.signed_at)) && mayDo(r.role, 'pay_plan_set') && nightsBetween(r.check_in, r.check_out) >= r.plan_min_nights && ['offered', 'accepted', 'confirmed', 'checked_in'].includes(r.status) && <div className="flex flex-wrap gap-x-6 gap-y-2 mb-4 text-sm">
      <details><summary className="underline cursor-pointer">{r.plan ? 'Split it again' : 'Let the guest pay in parts'}</summary><form action={payPlanSet} className="grid gap-2 mt-2 max-w-md"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label>How many equal parts<input name="parts" type="number" inputMode="numeric" min={2} max={12} required defaultValue={r.plan?.length ?? 3} className={input} /></label><p className="text-xs text-gray-600">The first part confirms the stay. The next ones are due one a month. {r.signed_at ? 'The guest gets an email with the days.' : 'The parts are in the agreement the guest signs.'}</p><div><button className={btn2}>Save the parts</button></div></form></details>
      {r.plan && <form action={payPlanRemove}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><button className="underline">One amount again</button></form>}</div>}
  </>;
  const held = r.payments.find((p) => p.kind === 'deposit_hold' && p.status === 'held');
  const finance = r.role === 'finance' || r.role === 'admin';
  const onlyKept = r.conflicts.every((c) => c.kind === 'buffer');
  // an open problem comes first; a solved one is history, near the end
  const troubled = r.ops.issues.some((i) => i.status !== 'resolved');
  // density-allow: one stay, and each card shows only at its own stage of it
  const problems = r.ops.issues.length > 0 && <Card title="Problems the guest reported" warn={troubled}>
    <ul className="text-sm divide-y divide-[var(--line)]">{r.ops.issues.map((i) => <li key={i.id} className="py-2"><Link href={`/staff/issues/${i.id}`} className="underline">{i.label}</Link> {i.urgent && <Badge tone="warn">urgent</Badge>} <Badge>{i.status}</Badge> {when(i.at)}</li>)}</ul></Card>;
  return (<>
    <Head title={`Stay request ${r.number}`} lead={`${r.listing.title}, asked ${when(r.placed_at)}`}><Badge tone={statusTone(r.status)}>{words(r.status)}</Badge>{r.book_choice_note ? <Badge tone="gold">Asked to book instantly</Badge> : r.book_choice === 'request' ? <Badge>Chose Request to book</Badge> : null}</Head>
    {r.book_choice_note && <p className="text-sm mb-3" data-testid="asked-instant">{r.book_choice_note}</p>}
    <Flash sp={await searchParams} />
    <StaffDataChecks issues={r.data_checks} who={r.customer.name ?? 'the guest'} subject="guest" subjectId={r.customer.id} back={back} />
    <StayAsks v={asks} back={back} may={['admin', 'guest_support', 'operations'].includes(r.role)} listingId={r.listing.id} />
    {troubled && problems}
    {r.ops.buffer && <p className="text-sm mb-3" data-testid="buffer-let">{stop(`${r.ops.buffer.by ?? 'An Admin'} let this stay use nights kept for cleaning, ${when(r.ops.buffer.at)}: ${r.ops.buffer.reason}`)}</p>}
    {r.conflicts.length > 0 && onlyKept && <Card title="These nights are kept for cleaning" warn>
      <ul className="list-disc pl-5 text-sm">{r.conflicts.map((c) => <li key={c.id}>Beside <strong>{c.label}</strong>: {dayRange(c.from, c.to)}</li>)}</ul>
      <p className="text-sm mt-2">Change the dates with the guest, or ask an Admin to let this stay use them. No other guest has these nights.</p>
      {mayDo(r.role, 'buffer_override') && <form action={bufferOverride} className="mt-3 grid gap-2 max-w-xl"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Why it can be done (kept on the stay)<input name="reason" required minLength={5} maxLength={300} placeholder="The crew can clean it the same day" className={input} /></label><div><button className={btn2}>Let this stay use them</button></div></form>}</Card>}
    {r.conflicts.length > 0 && !onlyKept && <Card title="These dates clash" warn>
      <ul className="list-disc pl-5 text-sm">{r.conflicts.map((c) => <li key={c.id}>{c.kind === 'block' ? 'Calendar block' : c.kind === 'buffer' ? 'Kept for cleaning beside' : 'Stay'} <strong>{c.label}</strong>{c.status ? ` (${words(c.status)})` : ''}: {dayRange(c.from, c.to)}</li>)}</ul>
      <p className="text-sm mt-2">Change the dates below with the guest, remove the block on the <Link href={`/staff/calendar?listing=${r.listing.id}`} className="underline">calendar</Link>, or decline. A clashing stay cannot be confirmed.</p></Card>}
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title="The request">
        <dl className="text-sm divide-y divide-gray-100">{([['Place', r.listing.title], ['Check-in', day(r.check_in)], ['Check-out', day(r.check_out)], ['Guests', `${r.guests} (sleeps ${r.listing.max_guests})`], ['Estimate', dollars(r.estimate_cents)], ['Taken by', r.source === 'phone' ? 'Phone' : r.source === 'instant' ? 'Instant book' : 'The site'], ['Second contact', r.secondary_contact ? `${r.secondary_contact.name}${r.secondary_contact.phone ? `, ${r.secondary_contact.phone}` : ''}` : ''], ['Purpose', r.purpose ?? ''], ['Message', r.message ?? '']] as Array<[string, string]>)
          .filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-gray-600">{k}</dt><dd className="font-medium text-right whitespace-pre-line">{v}</dd></div>)}</dl>
        <p className="mt-3 flex flex-wrap gap-2"><Link href={`/staff/calendar?listing=${r.listing.id}`} className={btn2}>Open the calendar for this place</Link><Link href={`/book/${r.listing.slug}`} className={btn2}>Public page</Link></p>
      </Card>
      <Card title="The guest">
        <dl className="text-sm divide-y divide-gray-100">{([['Name', r.customer.name ?? ''], ['Email', r.customer.email ?? ''], ['Phone', phoneWords(r.customer.phone)]] as Array<[string, string]>).filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-gray-600">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
        {r.source !== 'owner' && r.customer.email && !r.call_first && mayDo(r.role, 'booking_status') && <div className="mt-3"><LeadEmailBox to={r.customer.email} send={emailGuest.bind(null, r.id)} subject={`Your stay ${r.number}`} /></div>}
        {r.lead_id && <p className="mt-3 text-sm"><Link href={`/staff/leads/${r.lead_id}`} className={btn2}>Open the lead</Link></p>}
        {r.source !== 'owner' && mayDo(r.role, 'person_only') && <PersonOnly id={r.id} back={back} on={!!r.ops.person_only} />}
      </Card>
    </div>

    {mayDo(r.role, 'offer_send') && ['requested', 'needs_info', 'offered'].includes(r.status) && <Card title={r.status === 'offered' ? 'Send a new offer (replaces the open one)' : 'Send the offer'}>
      {r.quote && <dl className="text-sm divide-y divide-gray-100 mb-3 max-w-xl">{r.quote.lines.map((l) => <div key={l.code + l.label} className="py-1.5 flex justify-between gap-4"><dt>{l.label}</dt><dd className="font-medium">{amount(l.amount_cents)}</dd></div>)}
        <div className="py-1.5 flex justify-between gap-4"><dt className="font-bold">Total today</dt><dd className="font-bold">{dollars(r.quote.total_cents, true)}</dd></div>
        <div className="py-1.5 flex justify-between gap-4"><dt>Damage deposit hold</dt><dd>{dollars(r.quote.deposit_cents, true)}</dd></div></dl>}
      {r.call_first && <p className="mb-3 text-sm border-l-4 border-[var(--accent)] pl-3" data-testid="call-first">{CALL_FIRST} {r.lead_id && <Link href={`/staff/leads/${r.lead_id}`} className="underline">Open the lead</Link>}</p>}
      <OfferForm id={r.id} back={back} />
      <p className="text-xs text-gray-600 mt-2">The guest gets one link to read the price, sign the agreement and pay. To change one line of an open offer, use Change the price or the dates below: the other lines keep their price.</p></Card>}
    {r.offers.length > 0 && <Card title="Offers">
      <ul className="divide-y divide-gray-100 text-sm">{r.offers.map((o) => <li key={o.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
        <span><Badge tone={o.status === 'accepted' ? 'dark' : o.status === 'sent' ? 'gold' : 'plain'}>{words(o.status)}</Badge> {dollars(o.total_cents, true)}, hold {dollars(o.deposit_cents, true)}, sent {when(o.sent_at)}{o.by ? ` by ${o.by}` : ' (instant book)'}{o.status === 'sent' ? `, open until ${when(o.expires_at)}` : ''}</span>
        {o.status === 'sent' && <span className="flex gap-2"><Link href={`/offer/${o.token}`} className="underline">Guest page</Link>
          {mayDo(r.role, 'offer_withdraw') && <details><summary className="underline cursor-pointer">Withdraw</summary><form action={offerWithdraw} className="grid gap-2 mt-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
            <label className="text-sm">A word to the guest (optional)<input name="note" maxLength={500} className={input} /></label><div><button className={btn2}>Withdraw and tell the guest</button></div></form></details>}</span>}</li>)}</ul>
      {mayDo(r.role, 'sign_paper') && r.status === 'offered' && <form action={signPaper} className="mt-3 flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Signed on paper by<input name="name" required minLength={2} className={input} /></label><button className={btn2}>Record a paper signature</button></form>}
      {!moneyCard && <div className="mt-4">{parts}</div>}</Card>}
    {r.source !== 'owner' && (!r.signed_at || current) && <PriceChange id={r.id} back={back} status={r.status} checkIn={r.check_in} checkOut={r.check_out} lines={current?.lines ?? []} changes={r.price_changes}
      may={priceRole(r.role, !!r.signed_at) && ['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out'].includes(r.status) && (r.status !== 'offered' || !!current)} />}
    {moneyCard && <Card title="Agreement and money">
      <dl className="text-sm divide-y divide-gray-100 max-w-xl mb-3">
        <div className="py-1.5 flex justify-between gap-4"><dt className="text-gray-600">Agreement</dt><dd className="font-medium text-right">{r.signature ? `Signed by ${r.signature.signer_name}, ${when(r.signature.signed_at)}${r.signature.method === 'paper' ? ', on paper' : ''} (version ${r.signature.version})` : 'Not signed'}</dd></div>
        <div className="py-1.5 flex justify-between gap-4"><dt className="text-gray-600">Total</dt><dd className="font-medium">{dollars(r.total_cents ?? r.estimate_cents, true)}</dd></div>
        <div className="py-1.5 flex justify-between gap-4"><dt className="text-gray-600">Received</dt><dd className="font-medium">{dollars(r.paid_cents, true)} {r.balance_cents > 0 ? <Badge tone="warn">Owed {dollars(r.balance_cents, true)}</Badge> : r.paid_at ? <Badge tone="dark">Paid</Badge> : null}</dd></div>
        {r.price_credit_cents > 0 && <div className="py-1.5 flex justify-between gap-4"><dt className="text-gray-600">To give back</dt><dd className="font-medium">{dollars(r.price_credit_cents, true)} <Badge tone="gold">The price went down</Badge></dd></div>}
        <div className="py-1.5 flex justify-between gap-4"><dt className="text-gray-600">Check-in details</dt><dd className="font-medium">{r.checkin_open ? 'Open to the guest now' : 'Closed to the guest (opens before check-in for a signed, paid stay)'}</dd></div>
      </dl>
      {r.payments.length > 0 && <ul className="divide-y divide-gray-100 text-sm mb-3">{r.payments.map((p) => <li key={p.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
        <span>{KIND[p.kind] ?? p.kind}, {words(p.method)}, {when(p.at)}{p.by ? `, ${p.by}` : ''}{p.note ? `: ${p.note}` : ''} <Badge tone={p.status === 'failed' || p.status === 'expired' ? 'warn' : p.status === 'held' ? 'gold' : 'plain'}>{words(p.status)}</Badge></span>
        <span className="flex items-center gap-3"><strong>{p.kind === 'refund' ? '-' : ''}{dollars(p.status === 'captured' ? p.captured_cents : p.amount_cents, true)}</strong>
          {p.kind === 'deposit_hold' && p.status === 'held' && !!r.ops.hold_waits?.length && <Link href="#deposit" className="underline">What it waits for</Link>}
          {p.kind === 'deposit_hold' && p.status === 'held' && !r.ops.hold_waits?.length && finance && <form action={depositRelease}><input type="hidden" name="payment_id" value={p.id} /><input type="hidden" name="back" value={back} /><button className={btn2}>Release the hold</button></form>}</span>
          {finance && canPutRight(p, r.status) && <details className="w-full"><summary className="underline cursor-pointer">Put it right</summary><form action={paymentFix} className="grid sm:grid-cols-3 gap-2 items-end mt-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="payment_id" value={p.id} /><input type="hidden" name="back" value={back} />
            <label>Stay it belongs to (empty: type it again after)<input name="to" maxLength={12} placeholder="BK-10001" className={input} /></label><label>Why<input name="reason" required minLength={5} maxLength={300} className={input} /></label><div><button className={btn2}>Take it off this stay</button></div></form></details>}</li>)}</ul>}
      {r.deposit_invoices.map((x) => <p key={x.id} className="text-sm mb-3" data-testid="deposit-invoice"><Badge tone={x.taken ? 'dark' : 'gold'}>Deposit</Badge> Invoice {finance ? <Link href="/staff/invoices" className="underline">{x.number}</Link> : x.number} {x.taken ? 'took' : 'uses'} {dollars(x.cents, true)} of it{x.taken ? '' : '. Finance has not taken it yet'}.</p>)}
      {finance && r.payments.some((p) => p.kind === 'deposit_hold' && p.status === 'held') && !r.deposit_invoices.some((x) => !x.taken) && <p className="text-sm mb-3"><Link href={`/staff/invoices?stay=${r.id}`} className="underline">Write an invoice that uses the deposit</Link></p>}
      {r.etransfer_said && <p className="text-sm mb-3" data-testid="etransfer-said"><Badge tone="gold">e-Transfer on its way</Badge> The guest says {dollars(r.etransfer_said.amount_cents, true)} was sent {stop(when(r.etransfer_said.at))}</p>}
      {parts}
      {r.balance_cents > 0 && <div className="flex flex-wrap gap-x-6 gap-y-2 mb-4 text-sm">
        {mayDo(r.role, 'pay_link') && <details><summary className="underline cursor-pointer">Email the link to pay</summary><form action={payLink} className="grid gap-2 mt-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
          <label>A word to the guest (optional)<input name="note" maxLength={500} className={input} /></label><div><button className={btn2}>Send the link</button></div></form></details>}
        {finance && <details><summary className="underline cursor-pointer">The e-Transfer did not work</summary><form action={etransferDeclined} className="grid gap-2 mt-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
          <label>What went wrong (the guest reads it)<input name="reason" required minLength={5} maxLength={300} className={input} /></label><div><button className={btn2}>Tell the guest</button></div></form></details>}</div>}
      {finance && <div className="grid md:grid-cols-2 gap-4">
        <form action={paymentManual} className="grid gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><h3 className="font-semibold text-sm">Record money received another way</h3>
          <div className="grid grid-cols-2 gap-2"><label className="text-sm">Amount<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required className={input} /></label>
            <label className="text-sm">How<select name="method" className={input}><option value="etransfer">E-transfer</option><option value="cash">Cash</option><option value="card">Card terminal</option><option value="other">Other</option></select></label></div>
          <label className="text-sm">Note<input name="note" maxLength={500} className={input} /></label><label className="text-sm flex items-center gap-2"><input name="anyway" type="checkbox" className="h-5 w-5 shrink-0" />Record it anyway (a second one, or more than is open)</label><div><button className={btn2}>Record payment</button></div></form>
        <form action={refund} className="grid gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><h3 className="font-semibold text-sm">Refund</h3>
          <label className="text-sm">Amount (up to {dollars(r.paid_cents, true)}{r.status === 'cancelled' ? `; the guest gets back ${dollars(r.cancel.refund_cents, true)}` : ''})<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required defaultValue={r.price_credit_cents > 0 ? (r.price_credit_cents / 100).toFixed(2) : undefined} className={input} /></label>
          <label className="text-sm">Reason for the guest<input name="note" maxLength={500} defaultValue={r.price_credit_cents > 0 ? 'The price of your stay went down.' : undefined} className={input} /></label><div><button className={btn2}>Send refund</button></div>
          <p className="text-xs text-gray-600">Above the Finance limit a refund waits on <Link href="/staff/approvals" className="underline">Approvals</Link> for an Admin other than you.</p></form></div>}
      {!finance && <p className="text-xs text-gray-600">Recording money, refunds and releasing a hold are Finance actions.</p>}</Card>}
    {held && r.ops.hold_waits && r.ops.hold_waits.length > 0 && <section id="deposit" className="scroll-mt-28"><Card title={`The ${dollars(held.amount_cents, true)} deposit hold waits`} warn={['checked_out', 'completed'].includes(r.status)}>
      <HoldWaits rows={r.ops.hold_waits} stay={r.id} payment={held.id} back={back} role={r.role} /></Card></section>}
    {r.ops.ready && r.ops.ready.length > 0 && <div className="mb-4" data-guide="stay-ready"><GoodToGo lines={r.ops.ready} what="check-in" /></div>}
    {mayDo(r.role, 'check_in') && ((r.status === 'confirmed' && r.check_in <= torontoTomorrow()) || r.status === 'checked_in') && <Card title={r.status === 'confirmed' ? 'Arrival' : 'Departure'}>
      <form action={r.status === 'confirmed' ? checkIn : checkOut}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        {r.status === 'confirmed' && r.ops.ready?.some((l) => !l.done && !l.optional) && <label className="text-sm block mb-3 max-w-xl">Not everything is ready. Why does the guest go in anyway?<input name="reason" required minLength={5} maxLength={300} className={input} /></label>}
        <button className={btn}>{r.status === 'confirmed' ? 'Guest has checked in' : 'Guest has checked out'}</button></form></Card>}
    {mayDo(r.role, 'step_fix') && r.source !== 'owner' && r.ops.steps && <StepTimes id={r.id} back={back} status={r.status} steps={r.ops.steps} checkIn={r.check_in} checkOut={r.check_out} />}
    {mayDo(r.role, 'stay_cancel') && ['requested', 'needs_info', 'offered', 'accepted', 'confirmed'].includes(r.status) && <Card title="Cancel">
      <form action={stayCancel} className="grid gap-2 max-w-2xl"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        {r.paid_cents > 0 && <p className="text-sm">{untilCheckIn(r.cancel.days_before)}: the cancellation rule refunds {r.cancel.refund_pct}%{r.cancel.credit_cents > 0 ? `, and ${dollars(r.cancel.credit_cents, true)} goes back because the price went down` : ''}: {dollars(r.cancel.refund_cents, true)} of {dollars(r.cancel.paid_cents, true)}. Finance sends the refund after you cancel.</p>}
        <label className="text-sm">Reason (the guest reads it)<input name="reason" required maxLength={500} className={input} /></label>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" name="by_us" /> We are cancelling (refund everything)</label>
        <div><button className={btn2}>Cancel the stay</button></div></form></Card>}
    {movable && <Card title="Move to another place">
      <form action={stayMove} className="grid gap-2 max-w-xl"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <p className="text-sm">Same dates and price; the guest and both owners are told. Use it when a place goes offline or has a problem.</p>
        <label className="text-sm">Move to<select name="listing_id" required className={input}><option value="">Pick a live place</option>{places.map((l) => <option key={l.id} value={l.id}>{l.title}{l.city ? `, ${l.city}` : ''}</option>)}</select></label>
        <label className="text-sm">Why (the guest reads it)<input name="reason" required minLength={5} maxLength={500} className={input} /></label>
        <div><button className={btn2}>Move the stay</button></div></form></Card>}
    {r.source === 'owner' && <Card title="Owner's own stay"><p className="text-sm">The owner blocked these nights for themselves at $0. It is not on their statement.</p></Card>}
    {r.cancel_reason && <Card title="Cancelled"><p className="text-sm">{r.cancel_reason}</p></Card>}
    {mayDo(r.role, 'booking_status') && NEXT[r.status] && <Card title="Answer">
      <form action={bookingStatus} className="grid gap-3 max-w-2xl">
        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm font-medium" htmlFor="reply">Message to the guest (goes in the email; needed when you ask a question)</label>
        <textarea id="reply" name="reply" rows={3} className={input} defaultValue="" />
        <div className="flex flex-wrap gap-2">{NEXT[r.status]!.filter(([v]) => v !== 'cancelled' || !mayDo(r.role, 'stay_cancel')).map(([v, label], i) => <button key={v} name="status" value={v} className={i === 0 && v !== 'confirmed' ? btn : btn2}>{label}</button>)}</div>
        <p className="text-xs text-gray-600">The guest gets a BOOOK email for confirm, question, decline and cancel. Confirm the dates here only when the stay is paid another way; otherwise send an offer above.</p>
      </form></Card>}
    {r.staff_reply && <Card title="Last message to the guest"><p className="text-sm whitespace-pre-line">{r.staff_reply}</p></Card>}
    {r.ops.id_required && ['accepted', 'confirmed', 'checked_in'].includes(r.status) || r.ops.guest_id ? <section id="guest-id"><Card title="Guest ID" warn={r.ops.guest_id?.status === 'submitted'}>
      {!r.ops.guest_id ? <p className="text-sm">The guest has not sent their ID yet. The check-in details open once it is approved.</p> : (<>
        <p className="text-sm mb-2"><Badge tone={r.ops.guest_id.status === 'approved' ? 'dark' : r.ops.guest_id.status === 'rejected' ? 'warn' : 'gold'}>{r.ops.guest_id.status === 'submitted' ? 'waiting for a check' : words(r.ops.guest_id.status)}</Badge> Sent {when(r.ops.guest_id.submitted_at)}{r.ops.guest_id.reviewed_at ? `, checked by ${r.ops.guest_id.by ?? 'staff'} ${when(r.ops.guest_id.reviewed_at)}` : ''}{r.ops.guest_id.reason ? `: ${r.ops.guest_id.reason}` : ''}</p>
        {r.ops.guest_id.files.length > 0 ? <p className="text-sm flex gap-3">{r.ops.guest_id.files.map((f, i) => <a key={f} href={`/api/files/${f}`} target="_blank" rel="noopener" className="underline">{i === 0 ? 'Front' : 'Back'}</a>)}</p> : <p className="text-sm text-[var(--text-2)]">{r.ops.guest_id.from ? `We checked this ID on stay ${r.ops.guest_id.from}. The guest does not send it again.` : 'The photos were deleted after the stay.'}</p>}
        {(r.ops.guest_id.status === 'submitted' || r.ops.guest_id.from) && ['guest_support', 'operations', 'admin'].includes(r.role) && <div className="grid md:grid-cols-2 gap-3 mt-3">
          {!r.ops.guest_id.from && <form action={idReview}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="approve" value="true" /><button className={btn}>The ID matches: approve</button></form>}
          <form action={idReview} className="grid gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="approve" value="false" />
            <label className="text-sm">What is wrong<select name="code" required defaultValue="" className={input}><option value="" disabled>Pick one</option>{(r.ops.id_fixes ?? []).map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}<option value="other">Something else</option></select></label>
            <label className="text-sm">In your own words (the guest reads it; needed for something else)<input name="reason" maxLength={150} className={input} /></label><p className="text-xs text-[var(--text-2)]">The guest reads exactly what to do and sends it from their stay page. It comes back to this list by itself.</p><div><button className={btn2}>Ask for it again</button></div></form></div>}</>)}
    </Card></section> : null}
    {r.ops.turnover && <Card title="Turnover">
      <p className="text-sm"><Badge tone={r.ops.turnover.status === 'done' ? (r.ops.turnover.damage_found ? 'warn' : 'dark') : 'gold'}>{r.ops.turnover.damage_found ? 'done, damage found' : words(r.ops.turnover.status)}</Badge> Ready by {when(r.ops.turnover.due_at)}, {r.ops.turnover.assignee ?? 'nobody assigned'}, {r.ops.turnover.photos.length} photo{r.ops.turnover.photos.length === 1 ? '' : 's'}. <Link href={`/staff/turnovers/${r.ops.turnover.id}`} className="underline">Open the turnover</Link></p>
      {r.ops.turnover.notes && <p className="text-sm mt-2 whitespace-pre-line">{r.ops.turnover.notes}</p>}
      {r.ops.turnover.photos.some((p) => p.kind === 'damage_photo') && <ul className="grid grid-cols-4 sm:grid-cols-8 gap-2 mt-2">{r.ops.turnover.photos.filter((p) => p.kind === 'damage_photo').map((p) => <li key={p.id}><a href={`/api/files/${p.id}`} target="_blank" rel="noopener"><Image unoptimized width={240} height={240} src={`/api/files/${p.id}`} alt="Damage photo" loading="lazy" className="aspect-square w-full object-cover border border-[var(--line)]" /></a></li>)}</ul>}
      {r.ops.turnover.status !== 'done' && r.payments.some((p) => p.kind === 'deposit_hold' && p.status === 'held') && <p className="text-xs text-[var(--text-2)] mt-2">The deposit hold is released after the crew&apos;s check-out photos are in.</p>}</Card>}
    <StaffCharges staff={staff} bookingId={r.id} status={r.status} role={r.role} back={back} />
    {r.source !== 'owner' && <Card title="Credit and thanks">
      <p className="text-sm">Credited to <strong>{r.ops.sales?.name ?? 'nobody yet'}</strong>. {r.ops.sales ? '' : 'The first Sales person to send an offer is credited.'}</p>
      {r.ops.rewards && <p className="text-sm">Rewards: <strong>{r.ops.rewards.tier}</strong>, {r.ops.rewards.balance} points{r.ops.rewards.codes.length > 0 ? `, open codes ${r.ops.rewards.codes.join(', ')}` : ''}.
        {r.ops.rewards.occasion ? ` This stay includes the guest's ${r.ops.rewards.occasion.why}: ${r.ops.rewards.occasion.pct}% off the nights is added to the offer by itself.` : ''}{r.ops.rewards.perks.length > 0 ? ` Perks: ${r.ops.rewards.perks.join('; ')}.` : ''}</p>}
      {r.ops.helped.length > 0 && <p className="text-sm text-[var(--text-2)]">Helped by {r.ops.helped.join(', ')}.</p>}
      {r.role === 'admin' && <form action={creditSet} className="grid sm:grid-cols-4 gap-2 items-end mt-2"><input type="hidden" name="back" value={`/staff/requests/${r.id}`} /><input type="hidden" name="id" value={r.id} />
        <label className="text-sm">Credit to<select name="staff_id" defaultValue={r.ops.sales?.id ?? ''} className={input}><option value="">Nobody</option>{r.ops.sales_people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="text-sm sm:col-span-2">Reason (kept on the stay)<input name="reason" required minLength={5} maxLength={300} className={input} /></label>
        <div><button className={btn2}>Change the credit</button></div></form>}</Card>}
    {!troubled && problems}
    {(r.ops.claims.length > 0 || ['checked_in', 'checked_out', 'completed'].includes(r.status)) && r.role !== 'sales' && <Card title="Damage claims" warn={r.ops.claims.some((c) => c.status === 'disputed')}>
      {r.ops.claims.length > 0 && <ul className="divide-y divide-[var(--line)] text-sm mb-3">{r.ops.claims.map((c) => <li key={c.id} className="py-2">
        <p><strong>{dollars(c.amount_cents, true)}</strong> <Badge tone={c.status === 'disputed' ? 'warn' : c.status === 'paid' ? 'dark' : 'gold'}>{words(c.status)}</Badge> {c.by ? `drafted by ${c.by}` : ''}{c.sent_at ? `, sent ${when(c.sent_at)}` : ''}{c.outside_ref ? `, listing site claim ${c.outside_ref}` : ''}</p>
        <p className="whitespace-pre-line mt-1">{c.reason}</p>{c.reply && <p className="mt-1 border-l-2 border-[var(--accent)] pl-3">Guest: {c.reply}</p>}
        {c.paid_cents && <p className="mt-1">Paid {dollars(c.paid_cents, true)}, reference {c.paid_ref}</p>}
        {finance && c.status === 'draft' && (c.mine && r.role !== 'admin' ? <p className="text-xs text-[var(--text-2)] mt-1">Someone else in Finance sends a claim you drafted.</p> :
          <form action={claimSend} className="mt-2"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="back" value={back} /><button className={btn}>Send the claim to the guest</button></form>)}
        {finance && ['draft', 'sent', 'disputed'].includes(c.status) && <form action={claimSettle} className="flex flex-wrap gap-2 items-end mt-2"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="back" value={back} />
          <label className="text-sm">Outcome<select name="outcome" className={input}><option value="paid">Paid</option><option value="withdrawn">Withdrawn</option>{r.role === 'admin' && <option value="written_off">Written off</option>}</select></label>
          <label className="text-sm">Amount paid ($)<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={(c.amount_cents / 100).toFixed(2)} className={input} /></label>
          <label className="text-sm">Payment reference<input name="reference" maxLength={120} className={input} /></label>
          <label className="text-sm">Note<input name="note" maxLength={500} className={input} /></label><button className={btn2}>Settle</button></form>}</li>)}</ul>}
      {['checked_in', 'checked_out', 'completed'].includes(r.status) && <form action={claimAdd} className="grid md:grid-cols-4 gap-2 items-end"><input type="hidden" name="booking_id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Amount ($)<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required className={input} /></label>
        <label className="text-sm">Listing site claim number (optional)<input name="outside_ref" maxLength={120} className={input} /></label>
        <label className="text-sm md:col-span-2">What was damaged and how the amount was worked out (the guest reads it)<textarea name="reason" required minLength={10} maxLength={1000} rows={2} className={input} /></label>
        <div className="md:col-span-4"><button className={btn2}>Draft a claim</button></div></form>}
      <p className="text-xs text-[var(--text-2)] mt-2">For damage the hold does not cover. Another person in Finance sends it; the guest answers on their stay page; the guest can pay it by card there, or Finance settles it with the payment reference.</p></Card>}
    {r.source !== 'owner' && <PersonHistory customer={r.customer.id} staff={staff} />}
    <Card title="Notes (staff only)">
      {r.notes.length > 0 && <ul className="divide-y divide-gray-100 mb-3 text-sm">{r.notes.map((n) => <li key={n.at} className="py-2"><p className="whitespace-pre-line">{n.body}</p><p className="text-xs text-gray-500">{n.author ?? 'Staff'}, {when(n.at)}{n.via === 'hub' ? ', from the hub' : ''}</p></li>)}</ul>}
      <form action={bookingNote} className="grid gap-2 max-w-2xl"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm font-medium" htmlFor="note">Add a note</label><textarea id="note" name="text" rows={2} required maxLength={2000} className={input} /><div><button className={btn2}>Save note</button></div></form>
    </Card>
  </>);
}
