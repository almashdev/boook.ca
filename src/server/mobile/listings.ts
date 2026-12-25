import 'server-only';
import { DbRefusal, rpc } from '@/lib/db/repo';
import type { MyBusiness, MyRequest } from '@/features/supply/account';
import { fileStore, UploadProblem } from '../files';
import { addPhotos, answerAsk, businessPage, nearBusiness, saveItem, uuid } from '../supply';
import { origin } from '../env';
import { body, fail, json, type Handler } from './kit';
import { businessDoc, claimDoc, editDoc, mineDoc, newDoc, postDoc, type Claim } from './listings-doc';

// Native API handlers for local businesses and people's own listings (REQ-119). The same database functions as the site's
// pages and actions (src/server/actions/supply.ts): the database checks whose listing it is on every call.
const MINE = '/account/listings', UUID = /^[0-9a-f-]{36}$/, TOKEN = /^[a-f0-9]{64}$/;
const GONE = () => fail('not_found', 'This page is not available.', 404);
const str = (b: Record<string, unknown>) => (k: string): string => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, 4000) : typeof b[k] === 'number' ? String(b[k]) : '');

export const HANDLERS: Record<string, Handler> = {
  'GET /listings/screen': async ({ url, session }) => {
    const path = (url.searchParams.get('path') ?? '').split('?')[0]!.replace(/\/+$/, ''), done = (d: unknown) => json({ ok: true, data: d });
    if (path === '/post-a-listing') return done(postDoc());
    let m = /^\/find\/b\/([a-z0-9-]+)$/.exec(path);
    if (m) { const b = await businessPage(m[1]!); return b?.items.length ? done(businessDoc(b, await nearBusiness(b), origin())) : GONE(); }
    m = /^\/claim\/([a-f0-9]{64})$/.exec(path);
    if (m) return done(claimDoc(m[1]!, await rpc<Claim | null>('supply_claim_view', { p_token: m[1] })));
    if (path !== MINE && !path.startsWith(`${MINE}/`)) return GONE();
    if (!session) return fail('auth', 'Sign in to see your listings.', 401);
    const mine = await rpc<{ businesses: MyBusiness[]; requests: MyRequest[] }>('supply_mine', { p_session: session });
    if (path === MINE) return done(mineDoc(mine));
    if (path === `${MINE}/new`) return done(newDoc(mine.businesses));
    const i = mine.businesses.flatMap((b) => b.items).find((x) => `${MINE}/${x.id}` === path);
    return i ? done(editDoc(i)) : GONE();
  },
  'POST /listings/claim': async ({ req }) => {
    const b = await body(req), token = typeof b.token === 'string' && TOKEN.test(b.token) ? b.token : null;
    if (!token) return fail('bad_request', 'This link has ended. Ask for a new one on your business page.', 400);
    if (b.photos_off === true) { await rpc('supply_site_photos_off', { p_token: token }); return json({ ok: true, data: {} }); }
    if (b.remove === true) { await rpc('supply_remove_use', { p_token: token }); return json({ ok: true, data: {} }); }
    return json({ ok: true, data: { token: (await rpc<{ session: string }>('supply_claim_use', { p_token: token, p_via: 'app' })).session } });
  },
  'POST /listings/act': async ({ req, session }) => {
    const b = await body(req), p = (b.p && typeof b.p === 'object' && !Array.isArray(b.p) ? b.p : {}) as Record<string, unknown>, s = str(p), p_session = session!;
    switch (b.do) {
      case 'item_save': {
        const r = await saveItem(p_session, s, (k) => p[k] === true, 'rules' in p);
        return typeof r === 'string' ? fail('bad_request', r, 400) : json({ ok: true, data: r.new ? { go: `${MINE}/${r.id}` } : {} });
      }
      case 'business_save': await rpc('supply_business_save', { p_session, p: { id: uuid(s('id')), name: s('name'), about: s('about'), website: s('website') } }); break;
      case 'item_state': await rpc('supply_item_state', { p_session, p_item: uuid(s('id')), p_do: s('what') }); if (s('what') === 'remove') return json({ ok: true, data: { go: MINE } }); break;
      case 'days_block': await rpc('supply_hold_add', { p_session, p_item: uuid(s('id')), p_from: s('from') || null, p_to: s('to') || s('from') || null }); break;
      case 'days_free': await rpc('supply_hold_drop', { p_session, p_hold: uuid(s('hold')) }); break;
      case 'photo_drop': await rpc('supply_photo_drop', { p_session, p_photo: uuid(s('photo')) }); break;
      case 'site_photos_off': await rpc('supply_my_photos_off', { p_session, p_item: uuid(s('id')) }); break;
      case 'answer': await answerAsk(p_session, s('ask'), p.yes === true, s('note')); break;
      default: return fail('bad_request', 'That action is not available.', 400);
    }
    return json({ ok: true, data: {} });
  },
  'POST /listings/upload': async ({ req, me, session }) => {
    const form = await req.formData().catch(() => null), id = String(form?.get('id') ?? '');
    const photos = ((form?.getAll('photos') ?? []) as unknown[]).filter((x): x is File => x instanceof File && x.size > 0).slice(0, 20);
    if (!UUID.test(id) || !photos.length) return fail('bad_request', 'Choose or take at least one photo.', 400);
    try { return json({ ok: true, data: { added: await addPhotos({ id: me!.id, session: session! }, id, photos) } }); }
    catch (e) { if (e instanceof UploadProblem || e instanceof DbRefusal) return fail('refused', e.message, 422); throw e; }
  },
  'GET /listings/photo/:id': async ({ id, session }) => {
    const f = id && UUID.test(id) ? await rpc<{ key: string; content_type: string } | null>('supply_photo_get', { p_id: id, p_session: session }) : null;
    const obj = f ? await fileStore()?.get(f.key) : null;
    if (!f || !obj) return fail('not_found', 'Not found.', 404);
    return new Response(obj.body as BodyInit, { headers: { 'content-type': f.content_type, 'cache-control': 'private, no-store', 'content-disposition': 'inline', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
  }
};
