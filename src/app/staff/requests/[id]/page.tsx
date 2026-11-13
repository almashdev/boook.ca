import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, btn, btn2, Card, Flash, Head, input, statusTone, when, words } from '@/features/portal/ui';
import { dollars } from '@/lib/money';
import { bookingNote, bookingStatus, checkIn, checkOut, depositRelease, offerSend, offerWithdraw, paymentManual, refund, signPaper, stayCancel } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type Line = { code: string; label: string; amount_cents: number };
const KIND: Record<string, string> = { stay: 'Payment', extra: 'Extra charge', refund: 'Refund', deposit_hold: 'Deposit hold' };
const amount = (c: number) => (c < 0 ? `-${dollars(-c, true)}` : dollars(c, true));
type Detail = { id: string; number: string; status: string; check_in: string; check_out: string; guests: number; purpose: string | null; message: string | null; placed_at: string; answered_at: string | null; estimate_cents: number; staff_reply: string | null;
  listing: { id: string; slug: string; title: string; max_guests: number }; customer: { name: string | null; email: string | null; phone: string | null; kind: string }; lead_id: string | null;
  conflicts: Array<{ kind: string; label: string; from: string; to: string; status?: string; id: string }>;
  source: string; total_cents: number | null; signed_at: string | null; paid_at: string | null; paid_cents: number; cancel_reason: string | null; secondary_contact: { name: string; phone: string | null } | null; role: string;
  quote: { lines: Line[]; total_cents: number; deposit_cents: number } | null; cancel: { days_before: number; refund_pct: number; refund_cents: number; paid_cents: number }; checkin_open: boolean;
  offers: Array<{ id: string; status: string; total_cents: number; deposit_cents: number; sent_at: string; expires_at: string; token: string; lines: Line[]; by: string | null }>;
  signature: { signer_name: string; signed_at: string; method: string; sha256: string; version: string } | null;
  payments: Array<{ id: string; kind: string; method: string; amount_cents: number; captured_cents: number; status: string; provider: string; note: string | null; at: string; by: string | null }>; notes: Array<{ at: string; body: string; author: string | null; via: string }> };
const NEXT: Record<string, Array<[string, string]>> = { requested: [['confirmed', 'Confirm the dates'], ['needs_info', 'Ask the guest a question'], ['declined', 'Decline'], ['cancelled', 'Cancel']],
  needs_info: [['confirmed', 'Confirm the dates'], ['requested', 'Back to new'], ['declined', 'Decline'], ['cancelled', 'Cancel']], offered: [['needs_info', 'Ask the guest a question'], ['declined', 'Decline']], checked_out: [['completed', 'Close the stay']] };

export default async function RequestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/requests/${id}`);
  const r = await door<Detail | null>(staff, 'staff_read', 'stay', { id });
  if (!r) notFound();
  const back = `/staff/requests/${r.id}`;
  const finance = r.role === 'finance' || r.role === 'admin';
  return (<>
    <Head title={`Stay request ${r.number}`} lead={`${r.listing.title}, asked ${when(r.placed_at)}`}><Badge tone={statusTone(r.status)}>{words(r.status)}</Badge></Head>
    <Flash sp={await searchParams} />
    {r.conflicts.length > 0 && <Card title="These dates clash" warn>
      <ul className="list-disc pl-5 text-sm">{r.conflicts.map((c) => <li key={c.id}>{c.kind === 'block' ? 'Calendar block' : 'Stay'} <strong>{c.label}</strong>{c.status ? ` (${words(c.status)})` : ''}: {c.from} to {c.to}</li>)}</ul>
      <p className="text-sm mt-2">Move the dates with the guest, remove the block on the <Link href={`/staff/calendar?listing=${r.listing.id}`} className="underline">calendar</Link>, or decline. A clashing stay cannot be confirmed.</p></Card>}
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title="The request">
        <dl className="text-sm divide-y divide-gray-100">{([['Place', r.listing.title], ['Check-in', r.check_in], ['Check-out', r.check_out], ['Guests', `${r.guests} (sleeps ${r.listing.max_guests})`], ['Estimate', dollars(r.estimate_cents)], ['Taken by', r.source === 'phone' ? 'Phone' : r.source === 'instant' ? 'Instant book' : 'The site'], ['Second contact', r.secondary_contact ? `${r.secondary_contact.name}${r.secondary_contact.phone ? `, ${r.secondary_contact.phone}` : ''}` : ''], ['Purpose', r.purpose ?? ''], ['Message', r.message ?? '']] as Array<[string, string]>)
          .filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-gray-600">{k}</dt><dd className="font-medium text-right whitespace-pre-line">{v}</dd></div>)}</dl>
        <p className="mt-3 text-sm"><Link href={`/staff/calendar?listing=${r.listing.id}`} className="underline">Open the calendar for this place</Link> · <Link href={`/book/${r.listing.slug}`} className="underline">Public page</Link></p>
      </Card>
      <Card title="The guest">
        <dl className="text-sm divide-y divide-gray-100">{([['Name', r.customer.name ?? ''], ['Email', r.customer.email ?? ''], ['Phone', r.customer.phone ?? '']] as Array<[string, string]>).filter(([, v]) => v).map(([k, v]) => <div key={k} className="py-2 flex justify-between gap-4"><dt className="text-gray-600">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
        {r.lead_id && <p className="mt-3 text-sm"><Link href={`/staff/leads/${r.lead_id}`} className="underline">Open the lead</Link></p>}
      </Card>
    </div>

    {['requested', 'needs_info', 'offered'].includes(r.status) && <Card title={r.status === 'offered' ? 'Send a new offer (replaces the open one)' : 'Send the offer'}>
      {r.quote && <dl className="text-sm divide-y divide-gray-100 mb-3 max-w-xl">{r.quote.lines.map((l) => <div key={l.code + l.label} className="py-1.5 flex justify-between gap-4"><dt>{l.label}</dt><dd className="font-medium">{amount(l.amount_cents)}</dd></div>)}
        <div className="py-1.5 flex justify-between gap-4"><dt className="font-bold">Total today</dt><dd className="font-bold">{dollars(r.quote.total_cents, true)}</dd></div>
        <div className="py-1.5 flex justify-between gap-4"><dt>Damage deposit hold</dt><dd>{dollars(r.quote.deposit_cents, true)}</dd></div></dl>}
      <form action={offerSend} className="grid md:grid-cols-4 gap-3 max-w-3xl items-end"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Discount (dollars)<input name="discount" type="number" min="0" step="0.01" className={input} /></label>
        <label className="text-sm">Discount reason<input name="discount_label" maxLength={60} className={input} /></label>
        <label className="text-sm">Prize code<input name="code" placeholder="BOOOK-XXXXXX" className={input} /></label>
        <label className="text-sm">Open for (hours)<input name="hours" type="number" min="1" max="720" placeholder="48" className={input} /></label>
        <label className="text-sm md:col-span-4">Message to the guest (optional)<textarea name="message" rows={2} maxLength={4000} className={input} /></label>
        <div className="md:col-span-4"><button className={btn}>Send the offer</button></div></form>
      <p className="text-xs text-gray-600 mt-2">The guest gets one link to read the price, sign the agreement and pay. One offer is open at a time.</p></Card>}
    {r.offers.length > 0 && <Card title="Offers">
      <ul className="divide-y divide-gray-100 text-sm">{r.offers.map((o) => <li key={o.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
        <span><Badge tone={o.status === 'accepted' ? 'dark' : o.status === 'sent' ? 'gold' : 'plain'}>{words(o.status)}</Badge> {dollars(o.total_cents, true)}, hold {dollars(o.deposit_cents, true)}, sent {when(o.sent_at)}{o.by ? ` by ${o.by}` : ' (instant book)'}{o.status === 'sent' ? `, open until ${when(o.expires_at)}` : ''}</span>
        {o.status === 'sent' && <span className="flex gap-2"><Link href={`/offer/${o.token}`} className="underline">Guest page</Link>
          <form action={offerWithdraw}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><button className="underline">Withdraw</button></form></span>}</li>)}</ul>
      {r.status === 'offered' && <form action={signPaper} className="mt-3 flex flex-wrap gap-2 items-end"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm">Signed on paper by<input name="name" required minLength={2} className={input} /></label><button className={btn2}>Record a paper signature</button></form>}</Card>}
    {(r.signature || r.payments.length > 0 || ['accepted', 'confirmed', 'checked_in', 'checked_out'].includes(r.status)) && <Card title="Agreement and money">
      <dl className="text-sm divide-y divide-gray-100 max-w-xl mb-3">
        <div className="py-1.5 flex justify-between gap-4"><dt className="text-gray-600">Agreement</dt><dd className="font-medium text-right">{r.signature ? `Signed by ${r.signature.signer_name}, ${when(r.signature.signed_at)}${r.signature.method === 'paper' ? ', on paper' : ''} (version ${r.signature.version})` : 'Not signed'}</dd></div>
        <div className="py-1.5 flex justify-between gap-4"><dt className="text-gray-600">Total</dt><dd className="font-medium">{dollars(r.total_cents ?? r.estimate_cents, true)}</dd></div>
        <div className="py-1.5 flex justify-between gap-4"><dt className="text-gray-600">Received</dt><dd className="font-medium">{dollars(r.paid_cents, true)} {r.paid_at ? <Badge tone="dark">Paid</Badge> : <Badge tone="warn">Owed {dollars(Math.max((r.total_cents ?? r.estimate_cents) - r.paid_cents, 0), true)}</Badge>}</dd></div>
        <div className="py-1.5 flex justify-between gap-4"><dt className="text-gray-600">Check-in details</dt><dd className="font-medium">{r.checkin_open ? 'Open to the guest now' : 'Closed to the guest (opens before check-in for a signed, paid stay)'}</dd></div>
      </dl>
      {r.payments.length > 0 && <ul className="divide-y divide-gray-100 text-sm mb-3">{r.payments.map((p) => <li key={p.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
        <span>{KIND[p.kind] ?? p.kind}, {words(p.method)}, {when(p.at)}{p.by ? `, ${p.by}` : ''}{p.note ? `: ${p.note}` : ''} <Badge tone={p.status === 'failed' || p.status === 'expired' ? 'warn' : p.status === 'held' ? 'gold' : 'plain'}>{words(p.status)}</Badge></span>
        <span className="flex items-center gap-3"><strong>{p.kind === 'refund' ? '-' : ''}{dollars(p.amount_cents, true)}</strong>
          {p.kind === 'deposit_hold' && p.status === 'held' && finance && <form action={depositRelease}><input type="hidden" name="payment_id" value={p.id} /><input type="hidden" name="back" value={back} /><button className={btn2}>Release the hold</button></form>}</span></li>)}</ul>}
      {finance && <div className="grid md:grid-cols-2 gap-4">
        <form action={paymentManual} className="grid gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><h3 className="font-semibold text-sm">Record money received another way</h3>
          <div className="grid grid-cols-2 gap-2"><label className="text-sm">Amount<input name="amount" type="number" min="0.01" step="0.01" required className={input} /></label>
            <label className="text-sm">How<select name="method" className={input}><option value="etransfer">E-transfer</option><option value="cash">Cash</option><option value="card">Card terminal</option><option value="other">Other</option></select></label></div>
          <label className="text-sm">Note<input name="note" maxLength={500} className={input} /></label><div><button className={btn2}>Record payment</button></div></form>
        <form action={refund} className="grid gap-2"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><h3 className="font-semibold text-sm">Refund</h3>
          <label className="text-sm">Amount (up to {dollars(r.paid_cents, true)}{r.status === 'cancelled' ? `; the cancellation rule gives ${dollars(r.cancel.refund_cents, true)}` : ''})<input name="amount" type="number" min="0.01" step="0.01" required className={input} /></label>
          <label className="text-sm">Reason for the guest<input name="note" maxLength={500} className={input} /></label><div><button className={btn2}>Send refund</button></div></form></div>}
      {!finance && <p className="text-xs text-gray-600">Recording money, refunds and releasing a hold are Finance actions.</p>}</Card>}
    {(r.status === 'confirmed' || r.status === 'checked_in') && <Card title={r.status === 'confirmed' ? 'Arrival' : 'Departure'}>
      <form action={r.status === 'confirmed' ? checkIn : checkOut}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <button className={btn}>{r.status === 'confirmed' ? 'Guest has checked in' : 'Guest has checked out'}</button></form></Card>}
    {['requested', 'needs_info', 'offered', 'accepted', 'confirmed'].includes(r.status) && <Card title="Cancel">
      <form action={stayCancel} className="grid gap-2 max-w-2xl"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        {r.paid_cents > 0 && <p className="text-sm">Check-in is {r.cancel.days_before} days away: the cancellation rule refunds {r.cancel.refund_pct}%, {dollars(r.cancel.refund_cents, true)} of {dollars(r.cancel.paid_cents, true)}. Finance sends the refund after you cancel.</p>}
        <label className="text-sm">Reason (the guest reads it)<input name="reason" required maxLength={500} className={input} /></label>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" name="by_us" /> We are cancelling (refund everything)</label>
        <div><button className={btn2}>Cancel the stay</button></div></form></Card>}
    {r.cancel_reason && <Card title="Cancelled"><p className="text-sm">{r.cancel_reason}</p></Card>}
    {NEXT[r.status] && <Card title="Answer">
      <form action={bookingStatus} className="grid gap-3 max-w-2xl">
        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm font-medium" htmlFor="reply">Message to the guest (goes in the email; needed when you ask a question)</label>
        <textarea id="reply" name="reply" rows={3} className={input} defaultValue="" />
        <div className="flex flex-wrap gap-2">{NEXT[r.status]!.map(([v, label], i) => <button key={v} name="status" value={v} className={i === 0 ? btn : btn2}>{label}</button>)}</div>
        <p className="text-xs text-gray-600">The guest gets a BOOOK email for confirm, question, decline and cancel. Confirm the dates here only when the stay is paid another way; otherwise send an offer above.</p>
      </form></Card>}
    {r.staff_reply && <Card title="Last message to the guest"><p className="text-sm whitespace-pre-line">{r.staff_reply}</p></Card>}
    <Card title="Notes (staff only)">
      {r.notes.length > 0 && <ul className="divide-y divide-gray-100 mb-3 text-sm">{r.notes.map((n) => <li key={n.at} className="py-2"><p className="whitespace-pre-line">{n.body}</p><p className="text-xs text-gray-500">{n.author ?? 'Staff'}, {when(n.at)}{n.via === 'hub' ? ', from the hub' : ''}</p></li>)}</ul>}
      <form action={bookingNote} className="grid gap-2 max-w-2xl"><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
        <label className="text-sm font-medium" htmlFor="note">Add a note</label><textarea id="note" name="text" rows={2} required maxLength={2000} className={input} /><div><button className={btn2}>Save note</button></div></form>
    </Card>
  </>);
}
