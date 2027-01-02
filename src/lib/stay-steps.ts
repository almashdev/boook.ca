import { clock12, day } from './dates.ts';

// Where a stay is, in nine steps, and the one thing to do next. The same answer on the site and in the phone app; the
// database has already decided what is open, this only puts it in order.
export interface StayFacts {
  status: string; check_in: string; check_out: string; paid: boolean; signed: boolean; balance_cents: number; /** due by today: less than the balance where the stay is paid in parts */ due_cents?: number; offer: boolean;
  id_required: boolean; id_status: string | null; opens: string; details_open: boolean; can_arrive: boolean; can_leave: boolean; can_review: boolean; reviewed: boolean; in_time: string; out_time: string;
  /** the check-out day is here (or passed), Toronto time */
  last_day: boolean;
  /** the damage deposit hold: done, on its way by itself, or waiting for the guest's card (null: no deposit) */
  deposit: 'done' | 'soon' | 'later' | 'needed' | null;
  /** an approved change waiting for the guest */
  answer: boolean;
  /** why a signed stay cannot go ahead now (days gone, nights taken); null: it can */
  shut: string | null;
  /** the last offer ended or was taken back, and no new one was asked for */
  ended: boolean;
}
/** The facts from what the database answers for a stay (account_stay, _ops, _more, _plan), for the site and the app. */
export function stayFacts(s: { status: string; check_in: string; check_out: string; paid_at?: string | null; signed_at?: string | null; checkin: unknown; offer: { token: string } | null; listing: { check_in_time: string; check_out_time: string } },
  ops: { id_required: boolean; id_status: string | null; hold?: { state: 'done' | 'soon' | 'later' | 'needed' } | null } | null, more: { self_check: boolean; can_arrive: boolean; can_leave: boolean; can_review: boolean; review: unknown } | null,
  plan: { balance_cents: number; due_cents?: number; offer_token: string | null; reviewed: boolean; in_time: string; out_time: string; ended_token?: string | null; asked_again?: boolean; shut?: string | null; asks: Array<{ status: string }> } | null, opens: string, today: string): StayFacts {
  return { status: s.status, check_in: s.check_in, check_out: s.check_out, paid: !!s.paid_at, signed: !!s.signed_at, balance_cents: plan?.balance_cents ?? 0, due_cents: plan?.due_cents, offer: !!(plan?.offer_token ?? s.offer?.token), id_required: ops?.id_required ?? false, id_status: ops?.id_status ?? null,
    opens, last_day: s.check_out <= today, details_open: !!s.checkin, can_arrive: !!(more?.self_check && more.can_arrive), can_leave: !!(more?.self_check && more.can_leave), can_review: !!more?.can_review, reviewed: plan?.reviewed ?? !!more?.review,
    in_time: plan?.in_time ?? s.listing.check_in_time, out_time: plan?.out_time ?? s.listing.check_out_time, deposit: ops?.hold?.state ?? null, answer: !!plan?.asks.some((a) => a.status === 'approved'), ended: !!plan?.ended_token && !plan.asked_again, shut: s.status === 'accepted' ? plan?.shut ?? null : null };
}
export type StepKey = 'request' | 'offer' | 'sign' | 'pay' | 'id' | 'check_in' | 'stay' | 'check_out' | 'review';
export type Go = 'offer' | 'id' | 'arrive' | 'leave' | 'review' | 'change' | 'details' | 'browse' | 'deposit';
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
  if (f.status === 'checked_in') return f.can_leave && f.last_day ? 'check_out' : 'stay';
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
  const due = f.due_cents ?? f.balance_cents;
  if (due > 0 && f.offer && f.status !== 'accepted') return say(due < f.balance_cents ? 'A part of your stay is due' : 'One payment is left', 'The amount is under Still to pay on this page. Your stay is as shown below.', 'offer', `Pay ${money(due)}`);
  if (f.shut) return say(f.shut, 'You owe nothing for these dates. Write to us below and we find you another place or other dates.', 'browse', 'Browse places');
  if (f.ended && f.status !== 'needs_info') return say('Your offer has ended', 'Nothing was charged. Ask for a new one and we send it by email.', 'offer', 'Ask for a new offer');
  if (f.deposit === 'needed' && !(f.status === 'confirmed' && f.id_required && f.id_status !== 'approved' && f.id_status !== 'submitted')) return say('Your damage deposit needs a card', 'It is a hold on your card, not a charge. It takes a minute.', 'deposit', 'Place the hold');
  switch (stayStep(f)) {
    case null: return f.status === 'declined' ? say('These dates are not available', 'Pick other dates or another place and we will look again.', 'browse', 'Browse places') : say('This stay is cancelled', 'You are welcome back any time.', 'browse', 'Browse places');
    case 'request': return f.status === 'needs_info' ? say('We asked you a question', 'Our question is in your email and in Messages below. Your answer moves the request on.') : say('We are checking your dates', 'Nothing to do now. Your offer comes by email and shows here.');
    case 'offer': return say('Your offer is ready', 'Read the price and the agreement, then sign and pay on one page.', 'offer', 'See the offer, sign and pay');
    case 'pay': return say('Pay to confirm your stay', 'You signed the agreement. The payment is the last step.', 'offer', 'Pay to confirm');
    case 'id': return f.id_status === 'submitted' ? say('We are checking your photo ID', 'Nothing to do now. The address and how to get in open once it is approved.') : say(f.id_status === 'rejected' ? 'Please send your photo ID again' : 'Send your photo ID', 'It takes a minute. The address and how to get in open once we have checked it.', 'id', 'Add my ID');
    case 'check_in': return f.can_arrive ? say('Tell us when you are in', 'Press the button once you are inside, so we know you arrived safely.', 'arrive', 'I have arrived')
      : f.details_open ? say(`Check-in is ${day(f.check_in)}, from ${clock12(f.in_time)}`, 'The address and how to get in are ready.', 'details', 'See how to get in')
      : say('You are all set', `Check-in is from ${clock12(f.in_time)} on ${day(f.check_in)}. From ${f.opens} the address and how to get in are here.`);
    case 'stay': return say('Enjoy your stay', `Check-out is by ${clock12(f.out_time)} on ${day(f.check_out)}. Leaving sooner? Use Leaving below.`);
    case 'check_out': return say(`Check-out is ${day(f.check_out)}, by ${clock12(f.out_time)}`, 'When you have left and locked up, press the button.', 'leave', 'I have left');
    default: return f.can_review ? say('How was it?', 'A few words help the next guests and our team.', 'review', 'Write my review') : f.reviewed ? say('Thank you', 'Thank you for staying with us and for your review.') : say('Thank you for staying with us', 'We hope to see you again.', 'browse', 'Find another place');
  }
}

/** What to have ready before arriving. `need` items hold up the check-in details; the rest are good to have. */
export interface ListItem { label: string; done: boolean; go: Go | 'phone' | 'contact' | 'rules' | null; need: boolean }
export function arrivalList(f: StayFacts, x: { has_phone: boolean; has_second_contact: boolean }): ListItem[] {
  if (f.status !== 'confirmed') return [];
  return [
    { label: 'Pay for the stay', done: f.paid && (f.due_cents ?? f.balance_cents) === 0, go: 'offer', need: true },
    ...(f.id_required ? [{ label: f.id_status === 'submitted' ? 'Send your photo ID (we are checking it)' : 'Send your photo ID', done: f.id_status === 'submitted' || f.id_status === 'approved', go: 'id' as const, need: true }] : []),
    ...(f.deposit ? [{ label: f.deposit === 'needed' ? 'Place the damage deposit hold' : f.deposit === 'done' ? 'Damage deposit hold' : 'Damage deposit hold (placed by itself before you arrive)', done: f.deposit === 'done', go: f.deposit === 'needed' ? 'deposit' as const : null, need: f.deposit === 'needed' }] : []),
    { label: 'Add your mobile number, so we can reach you on the day', done: x.has_phone, go: 'phone', need: false },
    { label: 'Add a second contact', done: x.has_second_contact, go: 'contact', need: false },
    { label: `Plan to arrive from ${clock12(f.in_time)}, or ask to come earlier`, done: false, go: 'change', need: false }
  ];
}

/** What a guest asked to change, in words. */
export const askWords = (a: { kind: string; want_date: string | null; want_time: string | null }): string => (a.kind === 'extend' ? `Stay to ${day(a.want_date)}` : a.kind === 'early_check_in' ? `Check-in from ${clock12(a.want_time)}` : `Check-out by ${clock12(a.want_time)}`);
const TIMES = (from: number, to: number) => Array.from({ length: (to - from) * 2 + 1 }, (_, i) => `${String(from + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
/** The half hours before check-in and after check-out a guest may ask for, each with its words. */
export function askTimes(p: { in_time: string; out_time: string }): { early: Array<[string, string]>; late: Array<[string, string]> } {
  const say = (t: string): [string, string] => [t, clock12(t)];
  return { early: TIMES(8, 23).filter((t) => t < p.in_time).map(say), late: TIMES(6, 22).filter((t) => t > p.out_time).map(say) };
}

/** What staff read above the form that puts a check-in or check-out right. */
export const STEP_NOTE = 'Recorded too late, or on the wrong stay? Put it right here. Nobody gets a message, and the reason stays on the stay.';
export type StepTimesFacts = { in_at: string | null; out_at: string | null; /** why the last step cannot be taken back; null: it can */ stop: string | null };
export type StepRow = { step: 'check_in' | 'check_out'; name: string; word: string; at: string | null; day: string; time: string; undo: boolean; stop: string | null };
/** The steps of a stay staff can put right now, each with the day and time its form starts with (Toronto). */
export function stepRows(status: string, s: StepTimesFacts, checkIn: string, checkOut: string, now = new Date()): StepRow[] {
  const at = (iso: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Toronto', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)).split(' ') as [string, string];
  const today = at(now.toISOString())[0];
  const row = (step: StepRow['step'], iso: string | null, due: string): StepRow => {
    const last = status === (step === 'check_in' ? 'checked_in' : 'checked_out') || (step === 'check_out' && status === 'completed');
    return { step, name: step === 'check_in' ? 'Check-in' : 'Check-out', word: step === 'check_in' ? 'check-in' : 'check-out', at: iso, day: iso ? at(iso)[0] : due > today ? today : due, time: iso ? at(iso)[1] : '', undo: last && !s.stop, stop: last ? s.stop : null };
  };
  if (!['confirmed', 'checked_in', 'checked_out', 'completed'].includes(status) || (status === 'confirmed' && checkIn > today)) return [];
  return [row('check_in', s.in_at, checkIn), ...(status === 'confirmed' ? [] : [row('check_out', s.out_at, checkOut)])];
}
