import type { AirwallexAdapter, Intent } from '@almash/kit/payments';

// Opening a card page again (REQ-112). The card form of a payment lasts about 50 minutes. A page opened later still takes
// the payment: the old one is closed first, so it can never be paid as well, and then a new one is made. A payment that
// went through, or that the bank is still working on, is never followed by another. Pure, with everything passed in: the
// page and the phone app (src/server/card-page.ts) use this one path.
export type CardOpen =
  | { state: 'pay'; intent: Intent; token: string }   // the card form
  | { state: 'done'; intent: Intent }                 // paid
  | { state: 'checking'; intent: Intent }             // the bank has not answered yet: no form, never a second payment
  | { state: 'go'; url: string }                      // the database says this payment goes on at another address
  | { state: 'closed' };                              // this payment is not open any more: start again

/** `again` opens the payment again once the old one is closed: the payment itself, the address where it goes on, or null when
 *  it is over. `owed` says if this very payment is still what is owed: a working form that is not is closed as well. */
export async function openCard(a: Pick<AirwallexAdapter, 'retrieveIntent' | 'cancelIntent'>, ref: string, again: (old: Intent) => Promise<Intent | string | null>, owed: (i: Intent) => Promise<boolean> = async () => true): Promise<CardOpen> {
  let i = await a.retrieveIntent(ref);
  const now = view(i);
  if (now && (now.state !== 'pay' || await owed(i))) return now;
  if (i.status !== 'canceled') {
    try { i = await a.cancelIntent(i.id, `renew:${i.id}:${Date.now()}`); } catch (e) {
      // it could not be closed: when it was paid meanwhile that is the answer, and while it is open no other one is made
      i = await a.retrieveIntent(ref);
      const late = view(i);
      if (late && late.state !== 'pay') return late;
      if (i.status !== 'canceled') throw e;
    }
  }
  const next = await again(i);
  if (next === null) return { state: 'closed' };
  if (typeof next === 'string') return { state: 'go', url: next };
  const open = view(next);
  if (!open) throw new Error('The payment could not be opened again.');
  return open;
}

/** What the payment is now; null: its card form is over and it is not paid. */
function view(i: Intent): CardOpen | null {
  if (i.status === 'succeeded') return { state: 'done', intent: i };
  if (i.status === 'processing' || i.status === 'requires_capture') return { state: 'checking', intent: i };
  return i.clientSecret && i.status !== 'canceled' ? { state: 'pay', intent: i, token: i.clientSecret } : null;
}

/** Fetch for the card provider. While a page is drawn, the framework answers a repeated read from its memory, so a payment
 *  read again after it was closed or paid would still look open. A call that carries a signal is always really sent. */
export const readFresh: typeof fetch = (url, init) => fetch(url, { ...init, signal: init?.signal ?? new AbortController().signal });
