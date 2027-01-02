'use server';

import { headers } from 'next/headers';
import { redirect } from './go';
import { addressKey } from '@almash/kit/security';
import { normalisePhone } from '@almash/kit/track';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { clientIp, env } from '../env';
import { payoutRefresh, payoutSetupUrl } from '../owners';

// The partner page is a key link (no sign-in): every call carries the id and the key, and the database checks the key's
// hash each time. A wrong key does nothing.
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
const ids = (f: FormData) => { const id = s(f, 'id'), key = s(f, 'key'); return /^[0-9a-f-]{36}$/.test(id) && /^[a-f0-9]{64}$/.test(key) ? { id, key } : null; };

export async function partnerSign(f: FormData) {
  const k = ids(f);
  if (!k) redirect('/partners');
  const page = `/partners/portal/${k.id}/${k.key}`;
  try {
    const ip = await addressKey(clientIp(await headers()), env('VISITOR_SALT') ?? 'local');
    await rpc('partner_sign', { p_id: k.id, p_key: k.key, p_name: s(f, 'name'), p_agree: f.get('agree') === 'on', p_sha: s(f, 'sha256'), p_ip_key: ip });
  } catch (e) { if (!(e instanceof DbRefusal)) throw e; redirect(`${page}?error=${encodeURIComponent(e.message)}`); }
  redirect(`${page}?signed=1`);
}
/** A partner hands in a property owner who agreed to it (0284). The database checks the key, the agreement and the daily limit. */
export async function partnerLead(f: FormData) {
  const k = ids(f);
  if (!k) redirect('/partners');
  const page = `/partners/portal/${k.id}/${k.key}`, phone = s(f, 'phone') ? normalisePhone(s(f, 'phone')) : '';
  if (phone === null) redirect(`${page}?error=${encodeURIComponent('That phone number does not look right. Please check it.')}#hand-in`);
  try {
    await rpc('partner_lead_add', { p_id: k.id, p_key: k.key, p: { name: s(f, 'name'), email: s(f, 'email'), phone, city: s(f, 'city'), about: s(f, 'about'), agreed: f.get('agreed') === 'on' }, p_rate_key: await addressKey(clientIp(await headers()), env('VISITOR_SALT') ?? 'local') });
  } catch (e) { if (!(e instanceof DbRefusal)) throw e; redirect(`${page}?error=${encodeURIComponent(e.message)}#hand-in`); }
  redirect(`${page}?handed=1#hand-in`);
}
export async function partnerPayoutSetup(f: FormData) {
  const k = ids(f);
  if (!k) redirect('/partners');
  const page = `/partners/portal/${k.id}/${k.key}`;
  const who = await rpc<{ party_id: string; email: string; account_id: string | null } | null>('payout_who', { p_session: null, p_partner: k.id, p_key: k.key });
  if (!who) redirect('/partners');
  let url: string;
  try { url = await payoutSetupUrl(who, page); }
  catch (e) { redirect(`${page}?error=${encodeURIComponent(e instanceof Error && e.message.startsWith('Payouts are not') ? e.message : 'The payout setup page could not open. Please try again in a moment.')}`); }
  redirect(url);
}
export async function partnerPayoutCheck(f: FormData) {
  const k = ids(f);
  if (!k) redirect('/partners');
  const who = await rpc<{ party_id: string; account_id: string | null } | null>('payout_who', { p_session: null, p_partner: k.id, p_key: k.key });
  if (who) await payoutRefresh(who);
  redirect(`/partners/portal/${k.id}/${k.key}`);
}
