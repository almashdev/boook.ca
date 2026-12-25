'use server';

import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { env, rateIp } from '../env';
import { airwallexFor, airwallexOnly, cardTrouble, paymentEventOf } from '../airwallex';
import { paymentEvent } from '../stays';
import { settleHold } from '../deposit-hold';

/** The card window said yes: the server reads the Airwallex payment again (never the browser's word) and runs it through
 *  app.payment_event, as Airwallex's webhook does; the database keeps the event id, so the two never count twice. */
export async function settleCard(paymentId: string): Promise<{ ok: boolean; message?: string }> {
  const key = await addressKey(rateIp(await headers()), env('VISITOR_SALT') ?? 'local');
  if (!(await rpc<boolean>('rate_check', { p_key: `pay-settle:${key ?? 'none'}`, p_max: 60, p_window: '1 hour' }).catch(() => false))) return { ok: false, message: 'Too many tries. Wait a while.' };
  const aw = airwallexOnly();
  if (!aw || !/^[0-9a-f-]{36}$/.test(String(paymentId))) return { ok: false, message: 'Card payments are paused. Pay by Interac e-Transfer.' };
  try {
    const i = await airwallexFor(aw, paymentId);
    if (!i || i.metadata?.payment_id !== paymentId) return { ok: false, message: 'This payment was not found. Start again from your offer.' };
    if (i.metadata.kind === 'deposit_hold') return (await settleHold(i)) ? { ok: true } : { ok: false, message: i.lastError ?? 'The hold is not confirmed yet. Try again in a moment.' };
    const e = paymentEventOf(i);
    if (!e || e.type !== 'paid') return { ok: false, message: i.lastError ?? 'The payment is not confirmed yet. Try again in a moment.' };
    await paymentEvent(e);
    return { ok: true };
  } catch { return { ok: false, message: 'The payment could not be confirmed. Nothing was charged twice; try again.' }; }
}

/** The card form did not open for the guest, or stayed empty: staff hear of it once for each payment. The browser sends only a word
 *  the kit knows (CARD_TROUBLE), never its own text. The guest's page goes on whatever happens here. */
export async function cardFormTrouble(paymentId: string, what: unknown): Promise<void> {
  const key = await addressKey(rateIp(await headers()), env('VISITOR_SALT') ?? 'local');
  if (!(await rpc<boolean>('rate_check', { p_key: `card-trouble:${key ?? 'none'}`, p_max: 10, p_window: '1 hour' }).catch(() => false)) || !/^[0-9a-f-]{36}$/.test(String(paymentId))) return;
  try { await cardTrouble(paymentId, what); } catch { console.error('a card form that did not open could not be told'); }
}
