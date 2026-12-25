import 'server-only';
import { openCard, type CardOpen } from '@/lib/card-open';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { airwallexFor, airwallexOnly, paymentEventOf } from './airwallex';
import { payStep } from './mobile/flows/rules';
import { settleHold } from './deposit-hold';
import { paymentEvent, startPayment } from './stays';

/** The card page of a stay (from its offer), a tip or a deposit hold (from the guest's stay), for the site and the phone app. Null: there
 *  is no such payment. Each time a stay's page opens, the database is asked what is owed: a stay that is cancelled, paid
 *  another way or changed closes this payment and never takes its money. A tip or a deposit hold whose form is over starts
 *  again from the stay, where the database says if it is still open. */
export async function cardPage(id: string, from: { offer: string } | { tip: string } | { hold: string }): Promise<CardOpen | null> {
  const aw = airwallexOnly();
  if (!aw) return null;
  const first = await airwallexFor(aw, id);
  if (!first && 'hold' in from) return { state: 'closed' };   // cleared away after an hour: the stay page starts a new one
  if (!first || first.metadata?.payment_id !== id || (first.metadata.kind === 'deposit_hold') !== ('hold' in from)) return null;
  // the bank holds the deposit already: recorded now, once
  if (first.status === 'requires_capture') { await settleHold(first).catch(() => console.error('a held deposit could not be recorded from its page; the job records it')); return { state: 'done', intent: first }; }
  const o = !('offer' in from) ? await openCard(aw, first.id, async () => null)
    : await openCard(aw, first.id, async () => {
      const { url } = await startPayment(from.offer), step = payStep(url);
      return step?.kind === 'card' && step.payment_id === id ? airwallexFor(aw, id) : url;
    }, () => owed(from.offer, id));
  // paid at the bank and maybe not here yet (the guest closed the window, the bank's message is late): recorded now, once
  const e = o.state === 'done' ? paymentEventOf(o.intent) : null;
  if (e) await paymentEvent(e).catch(() => console.error('a paid card payment could not be recorded from its page; the bank\'s message records it'));
  return o;
}

/** Is this payment what the stay owes now? A refusal (a cancelled stay) is a no; no answer from the database is an error. */
async function owed(offer: string, id: string): Promise<boolean> {
  try {
    const p = await rpc<{ paid: boolean; payment_id?: string }>('payment_start', { p_token: offer });
    return !p.paid && p.payment_id === id;
  } catch (e) { if (e instanceof DbRefusal && e.shown) return false; throw e; }
}
