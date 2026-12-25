import 'server-only';
import { openCard, type CardOpen } from '@/lib/card-open';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { airwallexFor, airwallexOnly, paymentEventOf } from './airwallex';
import { payStep } from './mobile/flows/rules';
import { type ClaimPay, startClaim } from './owed';
import { paymentEvent, startPayment } from './stays';

/** The card page of a stay (from its offer) a damage claim or a tip (from the guest's stay), for the site and the phone app. Null: there
 *  is no such payment. Each time a stay's page opens, the database is asked what is owed: a stay that is cancelled, paid
 *  another way or changed closes this payment and never takes its money. A tip whose form is over starts again from the
 *  stay, where the database says if a tip can still be left. */
export async function cardPage(id: string, from: { offer: string } | { tip: string } | { claim: string; session: string }): Promise<CardOpen | null> {
  const aw = airwallexOnly();
  if (!aw) return null;
  const first = await airwallexFor(aw, id);
  if (!first || first.metadata?.payment_id !== id) return null;
  const o = 'tip' in from ? await openCard(aw, first.id, async () => null)
    : 'claim' in from ? await openCard(aw, first.id, async () => {
      const url = await startClaim(from.session, from.claim), step = payStep(url);
      return step?.kind === 'card' && step.payment_id === id ? airwallexFor(aw, id) : url;
    }, () => owes(() => rpc<ClaimPay>('account_claim_pay', { p_session: from.session, p_claim: from.claim }), id))
    : await openCard(aw, first.id, async () => {
      const { url } = await startPayment(from.offer), step = payStep(url);
      return step?.kind === 'card' && step.payment_id === id ? airwallexFor(aw, id) : url;
    }, () => owes(() => rpc<{ paid: boolean; payment_id?: string }>('payment_start', { p_token: from.offer }), id));
  // paid at the bank and maybe not here yet (the guest closed the window, the bank's message is late): recorded now, once
  const e = o.state === 'done' ? paymentEventOf(o.intent) : null;
  if (e) await paymentEvent(e).catch(() => console.error('a paid card payment could not be recorded from its page; the bank\'s message records it'));
  return o;
}

/** Is this payment what is owed now? A refusal (a cancelled stay) is a no; no answer from the database is an error. */
async function owes(ask: () => Promise<{ paid: boolean; payment_id?: string }>, id: string): Promise<boolean> {
  try {
    const p = await ask();
    return !p.paid && p.payment_id === id;
  } catch (e) { if (e instanceof DbRefusal && e.shown) return false; throw e; }
}
