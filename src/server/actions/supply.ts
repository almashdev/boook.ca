'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { GUEST_COOKIE, requireGuest } from '../guest';
import { answerAsk, saveItem, uuid } from '../supply';

// What a business does with its page and its listings (REQ-119). Every rule is the database's (app.supply_*); a refusal
// comes back to the same page in its own words.
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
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
/** "Remove my photos" on the emailed page: the photos of its own website go at once, the page stays. */
export async function removeSitePhotos(f: FormData) {
  const t = s(f, 'token'), back = `/claim/${/^[a-f0-9]{64}$/.test(t) ? t : 'x'}`;
  try { await rpc('supply_site_photos_off', { p_token: t }); } catch (e) { fail(back, e); }
  redirect(back);
}

export async function listingSaveMine(f: FormData) {
  const id = s(f, 'id'), back = id ? `${MINE}/${uuid(id)}` : `${MINE}/new`;
  const g = await requireGuest(back);
  let to = back;
  try {
    const r = await saveItem(g.session, (k) => s(f, k), (k) => f.get(k) === 'on', f.has('rules'));
    to = typeof r === 'string' ? `${back}?error=${encodeURIComponent(r)}` : `${MINE}/${r.id}?${r.new ? 'new' : 'ok'}=1`;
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
  try { await rpc('supply_photo_drop', { p_session: g.session, p_photo: uuid(s(f, 'photo')) }); } catch (e) { fail(`${MINE}/${id}`, e); }
  redirect(`${MINE}/${id}?ok=1`);
}
export async function sitePhotosOffMine(f: FormData) {
  const id = uuid(s(f, 'id')), g = await requireGuest(`${MINE}/${id}`);
  try { await rpc('supply_my_photos_off', { p_session: g.session, p_item: id }); } catch (e) { fail(`${MINE}/${id}`, e); }
  redirect(`${MINE}/${id}?ok=1`);
}
export async function requestAnswer(f: FormData) {
  const g = await requireGuest(MINE);
  try { await answerAsk(g.session, s(f, 'ask'), s(f, 'answer') === 'yes', s(f, 'note')); } catch (e) { fail(MINE, e); }
  redirect(`${MINE}?ok=1#requests`);
}
