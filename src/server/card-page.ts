import 'server-only';
import { openCard, type CardOpen } from '@/lib/card-open';
import { airwallexFor, airwallexOnly, renewAirwallex } from './airwallex';
import { payStep } from './mobile/flows/rules';
import { startPayment } from './stays';

/** The card page of a stay (from its offer) or a tip (from the guest's stay), for the site and the phone app. Null: there
 *  is no such payment. When the card form is over, a stay asks the database again what is owed (startPayment), so a stay
 *  paid another way is never charged; a tip goes on only while its own payment is still waiting. */
export async function cardPage(id: string, from: { offer: string } | { tip: string }): Promise<CardOpen | null> {
  const aw = airwallexOnly();
  if (!aw) return null;
  const first = await airwallexFor(aw, id);
  if (!first || first.metadata?.payment_id !== id) return null;
  return openCard(aw, first.id, async (old) => {
    if ('tip' in from) return renewAirwallex(aw, id, old);
    const { url } = await startPayment(from.offer);
    const step = payStep(url);
    return step?.kind === 'card' && step.payment_id === id ? airwallexFor(aw, id) : url;
  });
}
