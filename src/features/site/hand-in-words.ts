// A partner hands in a property owner (0284): one copy of the words for the website's partner page and the phone app's screen.
export interface HandedIn { name: string; at: string; stage: string; fee_cents: number | null }
export const HAND_IN = { title: 'Hand in a property owner', lead: 'Do you know an owner who wants us to manage a property? Ask them first. Then give us their name and a phone number or an email address, and our team calls them. The fee is for an owner who is new to us.',
  agreed: 'The owner agreed that BOOOK contacts them.', send: 'Hand in this owner', done: 'Thank you. Our team takes it from here. You see how it goes below.', list: 'Owners you handed in', none: 'None yet. Each owner you hand in shows here with how far we are.' } as const;
const STAGE: Record<string, string> = { sent: 'With our team', talking: 'We are in touch', call_booked: 'A call is booked', joined: 'Signed up as an owner', live: 'First property live', closed: 'Not going ahead' };
/** "First property live. Your fee: $250" */
export const stageWords = (h: HandedIn, money: (cents: number) => string): string => `${STAGE[h.stage] ?? 'With our team'}${h.fee_cents ? `. Your fee: ${money(h.fee_cents)}` : ''}`;
/** What is still needed before it can be sent. */
export const handInMissing = (f: { name: string; email: string; phone: string; agreed: boolean }): string[] =>
  [f.name.trim().length < 2 ? "the owner's name" : '', !f.email.trim() && !f.phone.trim() ? 'a phone number or an email address' : '', !f.agreed ? 'the tick that the owner agreed' : ''].filter(Boolean);
