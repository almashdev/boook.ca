'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { removeFiles } from '../files';
import { GUEST_COOKIE, requireGuest } from '../guest';
import { answered, priceOf } from '../supply';

// What a business does with its page and its listings (REQ-119). Every rule is the database's (app.supply_*); a refusal
// comes back to the same page in its own words.
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
const uuid = (v: string) => (/^[0-9a-f-]{36}$/.test(v) ? v : '00000000-0000-0000-0000-000000000000');
const fail = (to: string, e: unknown): never => { if (e instanceof DbRefusal) redirect(`${to}?error=${encodeURIComponent(e.message)}`); throw e; };
const MINE = '/account/listings';

/** The button on the emailed claim page: signs the business in and hands it its page. */
export async function claimPage(f: FormData) {
  const t = s(f, 'token'), back = `/claim/${/^[a-f0-9]{64}$/.test(t) ? t : 'x'}`;
  try {
    const r = await rpc<{ session: string }>('supply_claim_use', { p_token: t, p_via: ((await headers()).get('user-agent') ?? '').includes('BoookApp/') ? 'app' : 'web' });
    (await cookies()).set({ name: GUEST_COOKIE, value: r.session, path: '/', maxAge: 30 * 86_400, httpOnly: true, secure: true, sameSite: 'lax' });
  } catch (e) { fail(back, e); }
  redirect(`${MINE}?claimed=1`);
}
export async function claimRemove(f: FormData) {
  const t = s(f, 'token'), back = `/claim/${/^[a-f0-9]{64}$/.test(t) ? t : 'x'}`;
  try { await rpc('supply_remove_use', { p_token: t }); } catch (e) { fail(back, e); }
  redirect('/claim/removed');
}

export async function listingSaveMine(f: FormData) {
  const id = s(f, 'id'), back = id ? `${MINE}/${uuid(id)}` : `${MINE}/new`;
  const g = await requireGuest(back);
  const n = Number(s(f, 'capacity')), raw = s(f, 'price'), price = priceOf(raw);
  if (raw && price === null) redirect(`${back}?error=${encodeURIComponent('Type the price as a number, for example 120.')}`);
  let to = back;
  try {
    const r = await rpc<{ id: string; new: boolean }>('supply_item_save', { p_session: g.session, p: { ...(id ? { id: uuid(id) } : {}), ...(s(f, 'business_id') ? { business_id: uuid(s(f, 'business_id')) } : {}), business: s(f, 'business'), website: s(f, 'website'), kind: s(f, 'kind'), town: s(f, 'town'), region: s(f, 'region'),
      title: s(f, 'title'), description: s(f, 'description'), price_cents: price, price_unit: s(f, 'price_unit'), capacity: Number.isInteger(n) && n > 0 ? n : null, single: f.get('single') === 'on', share_ok: f.get('share_ok') === 'on' } });
    to = `${MINE}/${r.id}?${r.new ? 'new' : 'ok'}=1`;
  } catch (e) { fail(back, e); }
  redirect(to);
}
export async function businessSaveMine(f: FormData) {
  const g = await requireGuest(MINE);
  try { await rpc('supply_business_save', { p_session: g.session, p: { id: uuid(s(f, 'id')), name: s(f, 'name'), about: s(f, 'about'), website: s(f, 'website') } }); } catch (e) { fail(MINE, e); }
  redirect(`${MINE}?ok=1`);
}
export async function listingState(f: FormData) {
  const id = uuid(s(f, 'id')), g = await requireGuest(`${MINE}/${id}`), what = s(f, 'do');
  try { await rpc('supply_item_state', { p_session: g.session, p_item: id, p_do: what }); } catch (e) { fail(`${MINE}/${id}`, e); }
  redirect(what === 'remove' ? `${MINE}?ok=1` : `${MINE}/${id}?ok=1`);
}
export async function daysBlock(f: FormData) {
  const id = uuid(s(f, 'id')), g = await requireGuest(`${MINE}/${id}`);
  try { await rpc('supply_hold_add', { p_session: g.session, p_item: id, p_from: s(f, 'from') || null, p_to: s(f, 'to') || s(f, 'from') || null }); } catch (e) { fail(`${MINE}/${id}`, e); }
  redirect(`${MINE}/${id}?ok=1`);
}
export async function daysFree(f: FormData) {
  const id = uuid(s(f, 'id')), g = await requireGuest(`${MINE}/${id}`);
  try { await rpc('supply_hold_drop', { p_session: g.session, p_hold: uuid(s(f, 'hold')) }); } catch (e) { fail(`${MINE}/${id}`, e); }
  redirect(`${MINE}/${id}?ok=1`);
}
export async function photoDropMine(f: FormData) {
  const id = uuid(s(f, 'id')), g = await requireGuest(`${MINE}/${id}`);
  try { const key = await rpc<string | null>('supply_photo_drop', { p_session: g.session, p_photo: uuid(s(f, 'photo')) }); if (key) await removeFiles([key]); } catch (e) { fail(`${MINE}/${id}`, e); }
  redirect(`${MINE}/${id}?ok=1`);
}
export async function requestAnswer(f: FormData) {
  const g = await requireGuest(MINE);
  try {
    const r = await rpc<Parameters<typeof answered>[0]>('supply_answer', { p_session: g.session, p_ask: uuid(s(f, 'ask')), p_yes: s(f, 'answer') === 'yes', p_note: s(f, 'note') });
    await answered(r).catch(() => console.error('an answer email could not be queued'));
  } catch (e) { fail(MINE, e); }
  redirect(`${MINE}?ok=1#requests`);
}
