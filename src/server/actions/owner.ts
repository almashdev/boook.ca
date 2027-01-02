'use server';

import { headers } from 'next/headers';
import { redirect } from './go';
import { addressKey } from '@almash/kit/security';
import { encryptField, fieldKeysFromEnv, last4 } from '@almash/kit/security';
import { normalisePhone } from '@almash/kit/track';
import { DbRefusal, rpc } from '@/lib/db/repo';
import type { DbFn } from '@/lib/db/types';
import { clientIp, env } from '../env';
import { requireGuest } from '../guest';
import { unusedFiles } from '@/lib/photo-edit';
import { removeFiles } from '../files';
import { payoutRefresh, payoutSetupUrl } from '../owners';

// What a property owner does in their account. Every rule is the database's (app.owner_*); a refusal comes back to
// the same page in its own words and what was typed stays in the form.
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
const uuid = (v: string) => (/^[0-9a-f-]{36}$/.test(v) ? v : null);
const back = (path: string, q: string) => `${path}${path.includes('?') ? '&' : '?'}${q}`;
async function run(path: string, fn: DbFn, p: Record<string, unknown>, to?: (r: Record<string, unknown>) => string): Promise<never> {
  const g = await requireGuest(path);
  let next = path;
  try {
    const r = await rpc<Record<string, unknown>>(fn, { p_session: g.session, p });
    next = to?.(r) ?? path;
  } catch (e) {
    if (!(e instanceof DbRefusal)) throw e;
    redirect(back(path, `error=${encodeURIComponent(e.message)}`));
  }
  redirect(back(next, 'ok=1'));
}

export async function propertyAdd(f: FormData) {
  return run('/owner/properties/new', 'owner_property_add', { address: s(f, 'address'), city_id: s(f, 'city_id'), property_type: s(f, 'property_type') }, (r) => `/owner/properties/${String(r.id)}`);
}
export async function propertySave(f: FormData) {
  const id = uuid(s(f, 'id')) ?? '';
  return run(`/owner/properties/${id}`, 'owner_property_save', { id, title: s(f, 'title'), description: s(f, 'description'), bedrooms: s(f, 'bedrooms'), beds: s(f, 'beds'), baths: s(f, 'baths'),
    max_guests: s(f, 'max_guests'), amenities: s(f, 'amenities'), house_rules: s(f, 'house_rules'), price: s(f, 'price'), owner_min: s(f, 'owner_min'), owner_max: s(f, 'owner_max') });
}
export async function propertySubmit(f: FormData) { const id = uuid(s(f, 'id')) ?? ''; return run(`/owner/properties/${id}`, 'owner_property_submit', { id }); }
/** An owner takes back a file that is not approved. The stored file goes with the next round (app.supply_file_gone). */
export async function ownerFileRemove(f: FormData) { return run('/owner/documents', 'owner_file_remove', { id: uuid(s(f, 'id')) ?? '' }, () => '/owner/documents#files'); }
export async function photoChange(f: FormData) {
  const id = uuid(s(f, 'listing_id')) ?? '';
  const g = await requireGuest(`/owner/properties/${id}`);
  try {
    const r = await rpc<{ removed_key?: string | null; removed_edit?: string | null; removed_std?: string | null }>('owner_photo_change', { p_session: g.session, p: { listing_id: id, photo_id: s(f, 'photo_id'), action: s(f, 'action') } });
    await removeFiles(unusedFiles(r));
  } catch (e) { if (!(e instanceof DbRefusal)) throw e; redirect(`/owner/properties/${id}?error=${encodeURIComponent(e.message)}#photos`); }
  redirect(`/owner/properties/${id}?ok=1#photos`);
}
export async function ownStay(f: FormData) {
  const id = uuid(s(f, 'listing_id')) ?? '';
  return run(`/owner/properties/${id}`, 'owner_own_stay', { listing_id: id, check_in: s(f, 'check_in'), check_out: s(f, 'check_out'), guests: s(f, 'guests'), reason: s(f, 'reason') }, () => `/owner/properties/${id}${/^\d{4}-\d{2}-\d{2}$/.test(s(f, 'check_in')) ? `?month=${s(f, 'check_in').slice(0, 7)}` : ''}`);
}
/** The house guide: what the guest reads once their check-in details are open. */
export async function houseGuideSave(f: FormData) {
  const id = uuid(s(f, 'listing_id')) ?? '';
  return run(`/owner/properties/${id}/guide`, 'owner_house_guide_save', { listing_id: id, ...Object.fromEntries(['wifi_name', 'wifi_password', 'parking', 'heating', 'garbage', 'appliances', 'shutoffs', 'nearby'].map((k) => [k, s(f, k)])) });
}
export async function ownStayCancel(f: FormData) {
  const id = uuid(s(f, 'listing_id')) ?? '';
  return run(`/owner/properties/${id}`, 'owner_own_stay_cancel', { id: s(f, 'id') });
}
export async function offlineAsk(f: FormData) {
  const id = uuid(s(f, 'listing_id')) ?? '';
  return run(`/owner/properties/${id}`, 'owner_offline_ask', { listing_id: id, from: s(f, 'from'), to: s(f, 'to'), reason: s(f, 'reason') });
}
export async function profileSave(f: FormData) {
  const raw = s(f, 'phone'), phone = raw ? normalisePhone(raw) : '';
  if (raw && !phone) redirect(`/owner/profile?error=${encodeURIComponent('That phone number does not look right. Please check it.')}`);
  return run('/owner/profile', 'owner_profile_save', { name: s(f, 'name'), phone, company: s(f, 'company') });
}
export async function noticesRead() {
  const g = await requireGuest('/owner/updates');
  await rpc('notices_read', { p_session: g.session }).catch(() => undefined);
  redirect('/owner/updates');
}
export async function agreementSign(f: FormData) {
  const token = /^[a-f0-9]{64}$/.test(s(f, 'token')) ? s(f, 'token') : '';
  const path = `/owner/agreements/${token}`;
  const g = await requireGuest(path);
  try {
    const ip = await addressKey(clientIp(await headers()), env('VISITOR_SALT') ?? 'local');
    await rpc('owner_agreement_sign', { p_session: g.session, p_token: token, p_name: s(f, 'name'), p_agree: f.get('agree') === 'on', p_sha: s(f, 'sha256'), p_ip_key: ip, p_drawn: s(f, 'drawn') || null });
  } catch (e) { if (!(e instanceof DbRefusal)) throw e; redirect(`${path}?error=${encodeURIComponent(e.message)}`); }
  redirect(`${path}?signed=1`);
}
/** Set up (or finish) the payout account at the payment provider; the owner comes back to /owner/payouts. */
export async function payoutSetup() {
  const g = await requireGuest('/owner/payouts');
  const who = await rpc<{ party_id: string; email: string; account_id: string | null } | null>('payout_who', { p_session: g.session });
  if (!who) redirect('/owner/not-yet');
  let url: string;
  try { url = await payoutSetupUrl(who, '/owner/payouts'); }
  catch (e) { redirect(`/owner/payouts?error=${encodeURIComponent(e instanceof Error && e.message.startsWith('Nothing to set up') ? e.message : 'The payout setup page could not open. Please try again in a moment.')}`); }
  redirect(url);
}
export async function payoutCheck() {
  const g = await requireGuest('/owner/payouts');
  const who = await rpc<{ party_id: string; account_id: string | null } | null>('payout_who', { p_session: g.session });
  if (who) await payoutRefresh(who);
  redirect('/owner/payouts');
}

/** The owner's bank account for payouts. The number is encrypted here before it reaches the database; only the last four digits are ever shown again. */
export async function bankSave(f: FormData) {
  const digits = s(f, 'account_no').replace(/\D/g, '');
  let enc = '';
  if (digits.length >= 7 && digits.length <= 12) {
    try { enc = await encryptField(digits, fieldKeysFromEnv(process.env)); } catch { redirect(back('/owner/payouts', `error=${encodeURIComponent('Bank details cannot be saved right now. Please try again later.')}`)); }
  }
  return run('/owner/payouts', 'owner_bank_save', { account_holder: s(f, 'holder'), institution_no: s(f, 'institution_no'), transit_no: s(f, 'transit_no'), account_no: enc, account_last4: enc ? last4(digits) : '' });
}

// Data checks (REQ-029): the owner closes a warning for now from the pop-up in their account.
const ownerBack = (v: string) => (/^\/owner(\/[a-z0-9/_-]*)?$/.test(v) ? v : '/owner');
export async function dataCheckLater(f: FormData) { return run(ownerBack(s(f, 'back')), 'owner_data_check_later', { key: s(f, 'key') }); }
