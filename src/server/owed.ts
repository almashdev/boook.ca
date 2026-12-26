import 'server-only';
import type { OwedRow } from '@almash/kit/payments/owed';
import { owedRows, type OwedStay } from '@/lib/owed';
import { rpc } from '@/lib/db/repo';
import { airwallexOnly, startAirwallex } from './airwallex';
import { settings } from './public';
import { payProvider, startPayment, type MailRow } from './stays';

// What a guest still owes and the start of paying one row. Every amount is asked from the database when Pay is pressed and
// again when the card page opens (src/server/card-page.ts), so an older link never takes an older amount.
export async function owedFor(session: string, number: string | null = null): Promise<OwedRow[]> {
  const list = await rpc<OwedStay[]>('account_owed', { p_session: session, p_number: number });
  if (!list.length) return [];
  const s = payProvider() ? null : await settings();
  return owedRows(list, s && { email: s.etransfer_email || null, help: s.contact_email });
}
/** Where the guest goes to pay this row. Paid meanwhile (another tab, Finance): their stay, which shows it. */
export async function payOwed(session: string, key: string): Promise<string> {
  const claim = /^claim:([0-9a-f-]{36})$/.exec(key)?.[1], number = /^stay:(BK-\d{4,9})$/.exec(key)?.[1];
  if (claim) return startClaim(session, claim);
  if (!number) return '/account';
  const row = (await rpc<OwedStay[]>('account_owed', { p_session: session, p_number: number })).find((r) => r.key === key);
  return row?.offer_token ? (await startPayment(row.offer_token)).url : `/account/stays/${number}?paid=1`;
}
export type ClaimPay = MailRow & { paid: boolean; open: boolean; payment_id?: string; amount_cents?: number };
export async function startClaim(session: string, claim: string): Promise<string> {
  const p = await rpc<ClaimPay>('account_claim_pay', { p_session: session, p_claim: claim }), back = `/account/stays/${p.number}`;
  if (!p.open || !p.payment_id || !p.amount_cents) return `${back}?paid=1`;
  const provider = payProvider();
  if (!provider) return `${back}#owed`;   // cards off: the row says how to pay by e-Transfer
  const q = `claim=${claim}&back=${encodeURIComponent(back)}`, aw = provider === 'airwallex' ? airwallexOnly() : null;
  if (aw) {
    try { await startAirwallex(aw, { payment_id: p.payment_id, amount_cents: p.amount_cents, to: null, name: null, party: p.payment_id, reference: p.number, what: `BOOOK damage claim ${p.number}` }); } catch { throw new Error('provider'); }
    return `/pay/card/${p.payment_id}?${q}`;
  }
  await rpc('payment_ref_set', { p_payment: p.payment_id, p_ref: `fake_${p.payment_id}`, p_provider: 'fake' });
  return `/pay/test/${p.payment_id}?${q}`;
}
