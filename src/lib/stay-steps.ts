import { clock12, day } from './dates.ts';

// Where a stay is, in nine steps, and the one thing to do next. The same answer on the site and in the phone app; the
// database has already decided what is open, this only puts it in order.
export interface StayFacts {
  status: string; check_in: string; check_out: string; paid: boolean; signed: boolean; balance_cents: number; offer: boolean;
  id_required: boolean; id_status: string | null; opens: string; details_open: boolean; can_arrive: boolean; can_leave: boolean; can_review: boolean; reviewed: boolean; in_time: string; out_time: string;
  /** an approved change waiting for the guest */
  answer: boolean;
}
export type StepKey = 'request' | 'offer' | 'sign' | 'pay' | 'id' | 'check_in' | 'stay' | 'check_out' | 'review';
export type Go = 'offer' | 'id' | 'arrive' | 'leave' | 'review' | 'change' | 'details' | 'browse';
export interface StayStep { key: StepKey; label: string; state: 'done' | 'now' | 'later' }
export interface StayNext { title: string; body: string; go: Go | null; button: string | null }

const LABELS: Array<[StepKey, string]> = [['request', 'Request'], ['offer', 'Offer'], ['sign', 'Sign'], ['pay', 'Pay'], ['id', 'Photo ID'], ['check_in', 'Check-in'], ['stay', 'Your stay'], ['check_out', 'Check-out'], ['review', 'Review']];
const money = (c: number) => `$${(c / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

export function stayStep(f: StayFacts): StepKey | null {
  if (f.status === 'declined' || f.status === 'cancelled') return null;
  if (f.status === 'requested' || f.status === 'needs_info') return 'request';
  if (f.status === 'offered') return 'offer';
  if (f.status === 'accepted') return 'pay';
  if (f.status === 'confirmed') return f.id_required && f.id_status !== 'approved' ? 'id' : 'check_in';
  if (f.status === 'checked_in') return f.can_leave ? 'check_out' : 'stay';
  return 'review';
}
export function staySteps(f: StayFacts): StayStep[] {
  const now = stayStep(f);
  if (!now) return [];
  const list = LABELS.filter(([k]) => k !== 'id' || f.id_required || f.id_status !== null), at = list.findIndex(([k]) => k === now);
  return list.map(([key, label], i) => ({ key, label, state: i < at || (now === 'review' && f.reviewed) ? 'done' : i === at ? 'now' : 'later' }));
}
export function stayNext(f: StayFacts): StayNext {
  const say = (title: string, body: string, go: Go | null = null, button: string | null = null): StayNext => ({ title, body, go, button });
  if (f.answer) return say('We said yes to your change', 'Accept it below to add it to your stay.', 'change', 'See the change');
  if (f.balance_cents > 0 && f.offer && f.status !== 'accepted') return say(`${money(f.balance_cents)} is left to pay`, 'Pay it on your payment page. Your stay is as shown below.', 'offer', `Pay ${money(f.balance_cents)}`);
  switch (stayStep(f)) {
    case null: return f.status === 'declined' ? say('These dates are not available', 'Pick other dates or another place and we will look again.', 'browse', 'Browse places') : say('This stay is cancelled', 'You are welcome back any time.', 'browse', 'Browse places');
    case 'request': return f.status === 'needs_info' ? say('We asked you a question', 'Our question is in your email and in Messages below. Your answer moves the request on.') : say('We are checking your dates', 'Nothing to do now. Your offer comes by email and shows here.');
    case 'offer': return say('Your offer is ready', 'Read the price and the agreement, then sign and pay on one page.', 'offer', 'See the offer, sign and pay');
    case 'pay': return say('Pay to confirm your stay', 'You signed the agreement. The payment is the last step.', 'offer', 'Pay to confirm');
    case 'id': return f.id_status === 'submitted' ? say('We are checking your photo ID', 'Nothing to do now. The address and how to get in open once it is approved.') : say(f.id_status === 'rejected' ? 'Please send your photo ID again' : 'Send your photo ID', 'It takes a minute. The address and how to get in open once we have checked it.', 'id', 'Add my ID');
    case 'check_in': return f.can_arrive ? say('Tell us when you are in', 'Press the button once you are inside, so we know you arrived safely.', 'arrive', 'I have arrived')
      : f.details_open ? say(`Check-in is ${day(f.check_in)}, from ${clock12(f.in_time)}`, 'The address and how to get in are ready.', 'details', 'See how to get in')
      : say('You are all set', `Check-in is from ${clock12(f.in_time)} on ${day(f.check_in)}. From ${f.opens} the address and how to get in are here.`);
    case 'stay': return say('Enjoy your stay', `Check-out is by ${clock12(f.out_time)} on ${day(f.check_out)}.`);
    case 'check_out': return say(`Check-out is ${day(f.check_out)}, by ${clock12(f.out_time)}`, 'When you have left and locked up, press the button.', 'leave', 'I have left');
    default: return f.can_review ? say('How was it?', 'A few words help the next guests and our team.', 'review', 'Write my review') : f.reviewed ? say('Thank you', 'Thank you for staying with us and for your review.') : say('Thank you for staying with us', 'We hope to see you again.', 'browse', 'Find another place');
  }
}

/** What to have ready before arriving. `need` items hold up the check-in details; the rest are good to have. */
export interface ListItem { label: string; done: boolean; go: Go | 'phone' | 'contact' | 'rules' | null; need: boolean }
export function arrivalList(f: StayFacts, x: { has_phone: boolean; has_second_contact: boolean }): ListItem[] {
  if (f.status !== 'confirmed') return [];
  return [
    { label: 'Pay for the stay', done: f.paid && f.balance_cents === 0, go: 'offer', need: true },
    ...(f.id_required ? [{ label: f.id_status === 'submitted' ? 'Send your photo ID (we are checking it)' : 'Send your photo ID', done: f.id_status === 'submitted' || f.id_status === 'approved', go: 'id' as const, need: true }] : []),
    { label: 'Add your mobile number, so we can reach you on the day', done: x.has_phone, go: 'phone', need: false },
    { label: 'Add a second contact', done: x.has_second_contact, go: 'contact', need: false },
    { label: `Plan to arrive from ${clock12(f.in_time)}, or ask to come earlier`, done: false, go: 'change', need: false }
  ];
}
