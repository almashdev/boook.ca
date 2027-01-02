import 'server-only';
import { randomUUID } from 'node:crypto';
import { captureChecked } from '@almash/kit/payments';
import { putChecked, safeKey } from '@almash/kit/storage';
import { outage } from '@/lib/card-money';
import { rpc } from '@/lib/db/repo';
import { fileStore } from './files';
import { isProduction } from './env';
import { adapterFor, dropHold, releaseHold, type MailRow } from './stays';
import { coverScore, standardise } from './stay-set-standard';

// Jobs of the stay set: deposit holds let go once nothing is open (or after the hold days), holds renewed at the card
// provider before they lapse, and listing photos brought to one standard.

/** Holds with no charge open, after a clean turnover or the hold days: let go in the database, then at the provider. */
export async function releaseDeposits(): Promise<{ released: number }> {
  const due = await rpc<Array<{ payment_id: string }>>('deposits_to_release');
  let n = 0;
  for (const d of due) {
    const r = await rpc<(MailRow & { provider: string; payment_intent: string | null; amount: string }) | null>('deposit_auto_release', { p_payment: d.payment_id });
    if (r) { await releaseHold(r); n++; }
  }
  return { released: n };
}

type Held = { booking_id: string; number: string; amount_cents: number; provider: string; payment_intent: string | null; customer: string | null };
/** A new hold on the card of a hold we have, with the guest away. `key` makes a repeat the same hold. 'later': the processor gave no answer, which is not a refusal. */
async function holdAgain(d: Held, key: string, why: string): Promise<{ ref: string } | 'refused' | 'later'> {
  if (d.provider === 'fake' && !isProduction()) return { ref: `fake_hold_${d.booking_id}_${Date.now()}` };
  const adapter = adapterFor(d.provider);
  if (!adapter || !d.payment_intent) return 'refused';
  try {
    const old = await adapter.retrieveIntent(d.payment_intent);
    const customer = old.customerId ?? d.customer;
    if (!old.paymentMethodId || !customer) return 'refused';
    let hold = await adapter.chargeOffSession({ amountCents: d.amount_cents, customerId: customer, paymentMethodId: old.paymentMethodId, capture: 'manual', description: `Damage deposit hold ${d.number} (${why})`,
      metadata: { booking_id: d.booking_id, kind: 'deposit_hold' }, idempotencyKey: key });
    if (hold.status === 'processing') hold = await adapter.retrieveIntent(hold.id);   // a repeat gives the first answer again
    return hold.status === 'processing' ? 'later' : hold.status === 'requires_capture' ? { ref: hold.id } : 'refused';
  } catch (e) {
    console.error(`a deposit hold could not be placed again (${key})`);
    return outage(e) ? 'later' : 'refused';
  }
}

/** A card hold lapses at the provider after about 7 days. One still needed is renewed: a new hold on the same card, then
 *  the old one let go. A deposit that was changed is replaced the same way, with the new amount. A refusal becomes a To do for Finance (decide any charge before the old hold lapses). */
export async function renewDeposits(): Promise<{ renewed: number }> {
  const due = await rpc<Array<Held & { payment_id: string; changed?: boolean }>>('deposits_reauth_due');
  let n = 0;
  for (const d of due) {
    if (d.changed && !adapterFor(d.provider) && d.provider !== 'fake') continue;   // no processor to ask, which is not a refusal
    const h = await holdAgain(d, `rehold:${d.payment_id}:${d.amount_cents}`, 'renewed');
    if (h === 'later') continue;   // the same key is asked again at the next run
    const ok = h !== 'refused';
    const r = await rpc<{ ok: boolean; old_intent?: string | null } | null>('deposit_renewed', { p: { payment_id: d.payment_id, ok, ref: ok ? h.ref : null, amount_cents: d.amount_cents } });
    if (r?.ok) {
      n++;
      await dropHold(d.provider, r.old_intent);
    }
  }
  return { renewed: n };
}

/** Finance takes the deposit an invoice uses (0305). The database marked the ask, so one press alone comes here; its answer is written down, and
 *  what is left over is held again. No answer: nothing is written, and the same press later gets the same hold taken once. */
export async function takeDeposit(r: Record<string, unknown>): Promise<void> {
  const d = r as unknown as { id: string; stay: string; booking_id: string; provider: string; payment_intent: string | null; customer: string | null; capture_cents: number; rest_cents: number };
  const adapter = adapterFor(d.provider);
  let ok = d.provider === 'fake' && !isProduction();
  if (adapter && d.payment_intent) {
    try { await captureChecked(adapter, d.payment_intent, `capture:invoice:${d.id}`, d.capture_cents); ok = true; }
    catch (e) {
      console.error('a deposit for an invoice was not taken by the payment provider');
      if (outage(e)) return;
    }
  }
  const taken = await rpc<{ ok: boolean; repeat?: boolean }>('invoice_deposit_result', { p: { id: d.id, ok } });
  if (!taken.ok || d.rest_cents <= 0) return;
  const h = await holdAgain({ ...d, number: d.stay, amount_cents: d.rest_cents }, `rest:${d.id}`, 'the rest');
  const rest = await rpc<{ ok: boolean; extra?: boolean }>('invoice_deposit_rest', { p: { id: d.id, ok: typeof h !== 'string', ref: typeof h === 'string' ? null : h.ref } });
  if (rest.extra && typeof h !== 'string') await dropHold(d.provider, h.ref);
}

/** The photo standard: 4:3 at the size in Settings, colour and light levelled, sharpened a little, saved as JPEG with
 *  no location or camera data. The original is kept; the owner or staff can choose it instead. */
export async function standardisePhotos(): Promise<{ done: number }> {
  const job = await rpc<{ photos: Array<{ id: string; key: string; listing_id: string }>; width: number; height: number; quality: number } | []>('photo_std_take', { p_limit: 5 });
  if (Array.isArray(job) || !job.photos.length) return { done: 0 };
  const store = fileStore();
  const sharp = (await import('sharp')).default;
  let done = 0;
  for (const p of job.photos) {
    let error: string | null = null, key: string | null = null, score: number | null = null;
    try {
      const src = store ? await store.get(p.key) : null;
      if (!src || !store) throw new Error('The original photo could not be read.');
      const out = await standardise(sharp, src.body, job.width, job.height, job.quality);
      score = await coverScore(sharp, src.body);
      key = safeKey(`listings/${p.listing_id}/std-${randomUUID()}.jpg`);
      const put = await putChecked(store, key, out, 'image/jpeg');
      if (!put.ok) throw new Error(put.message);
      done++;
    } catch (e) { error = e instanceof Error ? e.message.slice(0, 200) : 'The photo could not be processed.'; key = null; }
    await rpc('photo_std_done', { p: { id: p.id, std_key: key, error, score } });
  }
  return { done };
}

