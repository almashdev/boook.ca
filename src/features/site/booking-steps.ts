import { monthName } from '../../lib/clock.ts';

// How a stay with BOOOK works: the page /how-it-works shows all six steps, a listing's page the first three.
export const STAY_STEPS: Array<{ name: string; text: string }> = [
  { name: 'Send a request', text: 'Choose a place, your dates and the number of guests. A request is an ask, not a booking, and it costs nothing.' },
  { name: 'Get your offer', text: 'A person on the team replies with an offer that lists the dates, every price, the taxes, the deposit hold and the cancellation terms.' },
  { name: 'Sign and pay', text: 'Accept the offer, sign the stay agreement on your phone and pay by card. The deposit is held on your card, not charged.' },
  { name: 'Send your photo ID', text: 'Upload your ID once from your account. After a team member approves it, the address and the way in open in your account.' },
  { name: 'Check in and stay', text: 'Follow the check-in steps in your account. Message the team from your stay page if anything is wrong.' },
  { name: 'Check out and review', text: 'After check-out the place is checked and the deposit hold is released. Then you can leave a review.' },
];
export const firstSteps = (): Array<[string, string]> => STAY_STEPS.slice(0, 3).map((s) => [s.name, s.text]);

/** Who a visitor rents one of our own listings from. The property owner is said to exist, never who it is. */
export function ownHost(l: { category: string; since?: string; has_owner?: boolean; city: string | null; market: string }, reply: string | null): Array<[string, string]> {
  return [['Name', 'BOOOK'], ['What we do', l.category !== 'property' ? 'We arrange it and answer your request' : l.has_owner ? 'We manage this place for its owner, from your request to check-out' : 'We manage this place, from your request to check-out'],
    ['Where', l.city ?? l.market], ...(l.since ? [['On BOOOK since', monthName(l.since.slice(0, 7))] as [string, string]] : []), ['How we answer', reply ?? 'A person on our team answers by email']];
}
