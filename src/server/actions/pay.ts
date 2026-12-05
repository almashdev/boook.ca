'use server';

import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { env, rateIp } from '../env';
import { airwallexFor, airwallexOnly } from '../airwallex';
import { helcimEvent, helcimFor, helcimOnly } from '../helcim';
import { paymentEvent } from '../stays';

/** The card window said yes: the server reads the Helcim or Airwallex payment again (never the browser's word) and runs it through
 *  app.payment_event, as Helcim's webhook does; the database keeps the event id, so the two never count twice. */
export async function settleCard(paymentId: string): Promise<{ ok: boolean; message?: string }> {
  const key = await addressKey(rateIp(await headers()), env('VISITOR_SALT') ?? 'local');
  if (!(await rpc<boolean>('rate_check', { p_key: `pay-settle:${key ?? 'none'}`, p_max: 60, p_window: '1 hour' }).catch(() => false))) return { ok: false, message: 'Too many tries. Wait a while.' };
  const h = helcimOnly(), aw = h ? null : airwallexOnly();
  if ((!h && !aw) || !/^[0-9a-f-]{36}$/.test(String(paymentId))) return { ok: false, message: 'Card payments are paused. Pay by Interac e-Transfer.' };
  try {
    const i = h ? await helcimFor(h, paymentId) : await airwallexFor(aw!, paymentId);
    if (!i || i.metadata?.payment_id !== paymentId) return { ok: false, message: 'This payment was not found. Start again from your offer.' };
    const e = helcimEvent(i);
    if (!e || e.type !== 'paid') return { ok: false, message: i.lastError ?? 'The payment is not confirmed yet. Try again in a moment.' };
    await paymentEvent(e);
    return { ok: true };
  } catch { return { ok: false, message: 'The payment could not be confirmed. Nothing was charged twice; try again.' }; }
}
