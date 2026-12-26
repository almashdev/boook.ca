import { dollars } from '@/lib/money';
import { dayClock } from '@/lib/clock';
import { chatSend, claimAnswer, depositHold, reviewSubmit, selfCheck } from '@/server/actions/guest';
import { ArrivalPhotos, GuestCharges, TipBox, type Tip } from '@/features/charges/GuestCharges';
import type { Charge } from '@/features/charges/types';
import { IdForm, IssueForm } from '@/features/uploads/parts';
import { Fold } from './Fold';

// The parts of a guest's stay page for the stay itself and after it: the photo ID, arriving and leaving, problems,
// messages with our team, charges and claims after the stay, and the review. The database decides what is open.
export interface StayOps { id_required: boolean; id_status: string | null; id_reason: string | null; id_back_only?: boolean; hold?: { state: 'done' | 'soon' | 'later' | 'needed'; amount_cents: number; refused: boolean; same_card: boolean } | null; charges: Charge[]; checkin_photos: number; can_add_checkin: boolean; tip: Tip | null }
export interface StayMore {
  self_check: boolean; can_arrive: boolean; can_leave: boolean; can_report: boolean; can_review: boolean; google_review_url: string | null;
  issues: Array<{ id: string; label: string; urgent: boolean; status: string; body: string; reply: string | null; at: string }>;
  claims: Array<{ id: string; amount_cents: number; reason: string; status: string; sent_at: string; reply: string | null; paid_cents: number | null }>;
  review: { rating: number; body: string | null; reply: string | null; status: string } | null;
  chat: { id: string; status: string; messages: Array<{ author: string; body: string; at: string; by: string | null }> } | null;
}
type Sp = { held?: string; reported?: string; reviewed?: string; google?: string; sent?: string; answered?: string; photos?: string; tipped?: string };
const box = 'bg-white border border-gray-200 p-5 mb-6';
const field = 'block w-full border border-gray-300 p-2 mt-1 text-base';
const btn = 'btn btn--ghost rounded-none! px-4 py-2 border border-[#0A0A0A] text-sm font-medium';
const gold = 'px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold';
const ISSUE = [['access', 'I cannot get in'], ['heating_cooling', 'Heating or cooling'], ['plumbing', 'Water or plumbing'], ['safety', 'Safety'], ['appliance', 'An appliance is not working'], ['wifi', 'Wifi'],
  ['cleanliness', 'Not clean'], ['damage', 'Something is damaged'], ['noise', 'Noise or neighbours'], ['other', 'Something else']] as const;
const CLAIM: Record<string, string> = { sent: 'Waiting for you', disputed: 'You disagreed: Finance is looking again', paid: 'Paid, thank you', written_off: 'Closed', withdrawn: 'Withdrawn' };
const Stars = ({ name, label, required }: { name: string; label: string; required?: boolean }) => (
  <fieldset className="mb-3"><legend className="text-sm font-medium">{label}{required ? '' : ' (optional)'}</legend>
    <div className="flex gap-3 mt-1">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="text-sm flex items-center gap-1 min-h-11 pr-1"><input type="radio" name={name} value={n} required={required} /> {n}</label>)}</div></fieldset>);

function Leave({ number, lastDay }: { number: string; lastDay: boolean }) {
  return (<>
      <p className="text-sm text-gray-700 mb-3">Close the windows, leave the keys as you found them, lock the door, then press the button. Our crew checks the place next and the deposit hold is let go after that.</p>
        <form action={selfCheck} className="grid gap-2"><input type="hidden" name="number" value={number} /><input type="hidden" name="step" value="out" />
          <label className="text-sm" htmlFor="leave-note">Anything we should know (optional)<input id="leave-note" name="note" maxLength={200} className={field} /></label>
          <div><button className={lastDay ? gold : btn}>I have left</button></div></form></>);
}

/** The damage deposit when it needs the guest: the same card once more, or another card on the secure card page. */
function DepositHold({ number, hold, held }: { number: string; hold: NonNullable<StayOps['hold']> | null; held: boolean }) {
  if (!hold || (hold.state !== 'needed' && !held)) return null;
  const amount = dollars(hold.amount_cents, true);
  return (<section id="deposit" className={`${box} scroll-mt-28`} aria-labelledby="deposit-h" data-testid="stay-deposit"><h2 id="deposit-h" className="text-xl font-bold mb-1">Your damage deposit</h2>
    {hold.state !== 'needed' ? <p role="status" className="text-sm">Thank you. The {amount} hold is on your card. Nothing is charged, and it goes back after your stay.</p> : (<>
      {hold.refused && <p role="alert" className="mb-3 border-l-4 border-red-600 bg-white p-3 text-sm">Your card refused the {amount} hold. This is often the card&apos;s limit. Nothing was charged.</p>}
      <p className="text-sm text-gray-700 mb-3">We hold {amount} on a card for your stay. It is a hold, not a charge: it goes back after check-out once our crew has checked the place.</p>
      <div className="flex flex-wrap gap-3">
        <form action={depositHold}><input type="hidden" name="number" value={number} /><input type="hidden" name="how" value="other" /><button className={gold}>{hold.same_card ? 'Use another card' : 'Add a card'}</button></form>
        {hold.same_card && <form action={depositHold}><input type="hidden" name="number" value={number} /><input type="hidden" name="how" value="same" /><button className={`${btn} min-h-12`}>Try the same card again</button></form>}
      </div></>)}
  </section>);
}

export function StayExtras({ number, ops, more, sp, lastDay }: { number: string; ops: StayOps | null; more: StayMore | null; sp: Sp; lastDay: boolean }) {
  if (!more) return null;
  const idOpen = ops && ops.id_required && ops.id_status !== 'approved';
  return (<>
    {idOpen && <section id="guest-id" className={`${box} scroll-mt-28`} aria-labelledby="id-h"><h2 id="id-h" className="text-xl font-bold mb-1">Your photo ID</h2>
      {ops!.id_status === 'submitted' ? <p className="text-sm">We have your ID and check it shortly. The address and how to get in open here once it is approved.</p> : (<>
        {!ops!.id_back_only && <p className="text-sm text-gray-700 mb-3">Before we share the address and how to get in, we check the photo ID of the guest who booked. Add a photo of your driver&apos;s licence, passport or other government ID. We delete it after your stay.</p>}
        {ops!.id_status === 'rejected' && ops!.id_reason && <p role="alert" className="mb-3 border-l-4 border-red-600 bg-white p-3 text-sm">{ops!.id_back_only ? '' : 'We could not accept the last one: '}{ops!.id_reason}</p>}
        <IdForm number={number} backOnly={!!ops!.id_back_only} look={{ field, button: btn }} /></>)}
    </section>}

    <DepositHold number={number} hold={ops?.hold ?? null} held={!!sp.held} />
    {more.self_check && more.can_leave && lastDay && <section id="leave" className={`${box} scroll-mt-28`} aria-labelledby="leave-h"><h2 id="leave-h" className="text-xl font-bold mb-1">Leaving</h2><Leave number={number} lastDay /></section>}
    {ops && <ArrivalPhotos number={number} count={ops.checkin_photos} open={ops.can_add_checkin} sp={sp} />}
    {ops && <GuestCharges number={number} charges={ops.charges} sp={sp} />}
    {ops && <TipBox number={number} tip={ops.tip} sp={sp} />}

    {more.claims.length > 0 && <section id="claims" className={box} aria-labelledby="claims-h"><h2 id="claims-h" className="text-xl font-bold mb-1">Damage claims</h2>
      {more.claims.map((c) => <div key={c.id} className="border-t border-gray-100 pt-3 mt-3 text-sm">
        <p className="font-semibold">{dollars(c.amount_cents, true)}: {CLAIM[c.status] ?? c.status}</p>
        <p className="text-gray-700 whitespace-pre-line mt-1">{c.reason}</p>
        {c.reply && <p className="mt-1 border-l-2 border-gray-300 pl-3">You wrote: {c.reply}</p>}
        {c.status === 'sent' && !c.reply && <div className="grid sm:grid-cols-2 gap-3 mt-3">
          <form action={claimAnswer}><input type="hidden" name="number" value={number} /><input type="hidden" name="id" value={c.id} /><input type="hidden" name="accept" value="true" />
            <p className="text-gray-700 mb-2">Pay it under <a href="#owed" className="underline">Still to pay</a>. You can accept it first and pay later.</p><button className={btn}>I accept the claim</button></form>
          <form action={claimAnswer} className="grid gap-2"><input type="hidden" name="number" value={number} /><input type="hidden" name="id" value={c.id} /><input type="hidden" name="accept" value="false" />
            <label>Why you disagree<textarea name="text" required minLength={10} maxLength={2000} rows={2} className={field} /></label><div><button className={btn}>Send my answer</button></div></form>
        </div>}
      </div>)}
    </section>}

    {(more.can_review || more.review) && <section id="review" className={`${box} scroll-mt-28`} aria-labelledby="review-h"><h2 id="review-h" className="text-xl font-bold mb-1">Your review</h2>
      {more.review ? (<>
        <p className="text-sm">{sp.reviewed ? 'Thank you for your review. ' : ''}You gave {more.review.rating} of 5 stars.</p>
        {more.review.body && <p className="text-sm text-gray-700 mt-1 whitespace-pre-line">{more.review.body}</p>}
        {more.review.reply && <p className="text-sm mt-2 border-l-2 border-[#C9A84C] pl-3">Our reply: {more.review.reply}</p>}
        {sp.google && more.google_review_url && <p className="text-sm mt-3">Glad you liked it. Would you share it on Google too? <a href={more.google_review_url} target="_blank" rel="noopener noreferrer" className="underline">Post it on Google</a></p>}
      </>) : (
        <form action={reviewSubmit}><input type="hidden" name="number" value={number} />
          <p className="text-sm text-gray-700 mb-3">How was your stay? Other guests read every review, and so does our team.</p>
          <Stars name="rating" label="Your stay overall (1 to 5 stars)" required />
          <div className="grid sm:grid-cols-2 gap-x-6"><Stars name="cleanliness" label="Cleanliness" /><Stars name="accuracy" label="As described" /><Stars name="communication" label="Our team" /><Stars name="location" label="Location" /></div>
          <label className="text-sm block mb-3" htmlFor="rv">A few words (optional)<textarea id="rv" name="body" maxLength={2000} rows={3} className={field} /></label>
          <p className="text-xs text-gray-600 mb-3">Your review shows on the place&apos;s page with your first name and the first letter of your last name.</p>
          <button className={gold}>Post my review</button></form>)}
    </section>}
  </>);
}

/** Report a problem and Messages: long forms, closed until needed. */
export function StayTalk({ number, status, more, sp, lastDay }: { number: string; status: string; more: StayMore | null; sp: Sp; lastDay: boolean }) {
  if (!more) return null;
  return (<>
    {more.self_check && more.can_leave && !lastDay && <Fold id="leave" title="Leaving" hint="Leaving sooner? Tell us here"><Leave number={number} lastDay={false} /></Fold>}
    {(more.can_report || more.issues.length > 0) && <Fold id="issues" title="Report a problem" hint={more.issues.some((i) => i.status !== 'resolved') ? 'We are on your last report' : undefined} open={!!sp.reported || more.issues.some((i) => i.status !== 'resolved')}>
      {sp.reported && <p role="status" className="mb-3 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">We have your report. A person on our team answers here and by email.</p>}
      {more.issues.length > 0 && <ul className="divide-y divide-gray-100 text-sm mb-4">{more.issues.map((i) => <li key={i.id} className="py-3">
        <p className="font-semibold">{i.label}{i.urgent ? ' (urgent)' : ''}: {i.status === 'resolved' ? 'fixed' : i.status === 'working' ? 'we are on it' : 'sent'}</p>
        <p className="text-gray-700 whitespace-pre-line">{i.body}</p>{i.reply && <p className="mt-1 border-l-2 border-[#C9A84C] pl-3">BOOOK: {i.reply}</p>}<p className="text-xs text-gray-500 mt-1">{dayClock(i.at)}</p></li>)}</ul>}
      {more.can_report && <IssueForm number={number} look={{ field, button: btn }}>
        <label className="text-sm">What is it about<select name="category" required className={field}><option value="">Pick one</option>{ISSUE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-sm">What is wrong<textarea name="body" required minLength={5} maxLength={2000} rows={3} className={field} /></label>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" name="on_arrival" /> It was like this when I arrived</label>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" name="urgent" /> It is urgent: I cannot stay like this</label>
        <p className="text-xs text-gray-600">Someone is hurt or there is a fire or a gas smell? Call 911 first, then tell us.</p></IssueForm>}
    </Fold>}

    {['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out', 'completed'].includes(status) && <Fold id="messages" title="Messages" hint="Write to our team about this stay" open={!!sp.sent || more.chat?.messages.at(-1)?.author === 'staff'}>
      <p className="text-sm text-gray-700 mb-3">Write to our team about this stay. We answer here and by email.</p>
      {more.chat && more.chat.messages.length > 0 && <ol className="space-y-2 text-sm mb-3">{more.chat.messages.map((m, i) => <li key={i} className={m.author === 'guest' ? 'text-right' : ''}>
        <span className={`inline-block max-w-[85%] px-3 py-2 text-left whitespace-pre-line ${m.author === 'guest' ? 'bg-[#F5F3F0]' : 'bg-[#0A0A0A] text-white'}`}>{m.body}</span>
        <span className="block text-xs text-gray-500 mt-1">{m.author === 'staff' ? `${m.by ?? 'BOOOK'}, ` : ''}{dayClock(m.at)}</span></li>)}</ol>}
      {sp.sent && <p role="status" className="mb-3 text-sm">Sent. We answer shortly.</p>}
      <form action={chatSend} className="grid gap-2"><input type="hidden" name="number" value={number} />
        <label className="text-sm" htmlFor="msg">Your message<textarea id="msg" name="body" required maxLength={2000} rows={2} className={field} /></label>
        <div><button className={btn}>Send</button></div></form>
    </Fold>}

  </>);
}
