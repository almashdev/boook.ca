import 'server-only';
import { rpc } from '@/lib/db/repo';
import { claimWords, type ClaimMail } from '@almash/kit/claim';
import { claimSteps, claimView, mailLater, saveClaimDoc } from '../claim';
import { visitorRate, visitorWithin } from '../visitor';
import type { MyBusiness, MyRequest } from '@/features/supply/account';
import { fileStore, UploadProblem } from '../files';
import { answerAsk, businessPage, nearBusiness, saveItem, uuid } from '../supply';
import { origin } from '../env';
import { giftTerms, invoicePage } from '../invoices';
import { giftDoc, invoiceDoc } from './invoice-doc';
import { kindTiles, pickFor, pickKinds } from '../pick';
import { readPick } from '@/lib/pick';
import { torontoToday } from '@/lib/toronto-day';
import { uploadKey } from '@almash/kit/uploads/server';
import { addOnce, picked } from '../uploads';
import { phoneSeen } from './device';
import { body, fail, json, type Handler } from './kit';
import { businessDoc, claimDoc, claimKeyDoc, claimStartDoc, claimStepsDoc, editDoc, mineDoc, newDoc, pickDoc, pickKindDoc, postDoc, type Claim, type Picked } from './listings-doc';

// Native API handlers for local businesses and people's own listings (REQ-119). The same database functions as the site's
// pages and actions (src/server/actions/supply.ts): the database checks whose listing it is on every call.
const MINE = '/account/listings', UUID = /^[0-9a-f-]{36}$/, TOKEN = /^[a-f0-9]{64}$/;
const GONE = () => fail('not_found', 'This page is not available.', 404);
const str = (b: Record<string, unknown>) => (k: string): string => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, 4000) : typeof b[k] === 'number' ? String(b[k]) : '');

const W = claimWords('BOOOK');
/** One step of a claim. The last one answers with a session of the account, and the app signs in with it. */
async function claimStep(s: (k: string) => string, agree: boolean, b: Record<string, unknown>): Promise<Response> {
  const session = s('session');
  const r = await rpc<{ done: boolean; session?: string; tell?: ClaimMail | null }>('supply_claim_save', { p: { session, via: 'app', step: s('step'), name: s('name'), business: s('business'), phone: s('phone'), about: s('about'), agree, signed: s('signed'), sha256: s('sha256') } });
  if (!r.done) return json({ ok: true, data: { go: `/claim/s.${session}` } });
  mailLater(r.tell); await phoneSeen(r.session!, b);
  return json({ ok: true, data: { token: r.session } });
}

/** The pick the address of a business page carries, if any. */
async function pickOf(q: URLSearchParams): Promise<Picked | undefined> {
  const a = readPick({ ...Object.fromEntries(q), kind: q.get('pick') ?? '' }, torontoToday()), k = a.kind ? (await pickKinds().catch(() => [])).find((x) => x.code === a.kind) : undefined;
  return k && { ...a, label: k.label, item: q.get('item') ?? '' };
}
export const HANDLERS: Record<string, Handler> = {
  'GET /listings/screen': async ({ url, session }) => {
    const path = (url.searchParams.get('path') ?? '').split('?')[0]!.replace(/\/+$/, ''), done = (d: unknown) => json({ ok: true, data: d });
    if (path === '/post-a-listing') return done(postDoc());
    if (path === '/pick') return done(pickDoc(await kindTiles()));
    if (path === '/gift-cards') { const t = await giftTerms(); return t.on ? done(giftDoc(t)) : GONE(); }
    const bill = /^\/invoice\/([a-f0-9]{32,80})$/.exec(path)?.[1];
    if (bill) { const v = await invoicePage(bill); return v ? done(invoiceDoc(bill, v)) : GONE(); }
    const kind = /^\/pick\/([a-z_]{2,20})$/.exec(path)?.[1];
    if (kind) { const k = (await pickKinds()).find((x) => x.code === kind); return k ? done(pickKindDoc(k)) : GONE(); }
    let m = /^\/find\/b\/([a-z0-9-]+)$/.exec(path);
    if (m) { const b = await businessPage(m[1]!); return b?.items.length ? done(businessDoc(b, await nearBusiness(b), origin(), await pickOf(url.searchParams))) : GONE(); }
    m = /^\/claim\/([a-f0-9]{64})$/.exec(path);
    if (m) return done(claimDoc(m[1]!, ...(await Promise.all([rpc<Claim | null>('supply_claim_view', { p_token: m[1] }), claimView(m[1]!)]))));
    m = /^\/claim\/([bdse])\.([a-z0-9-]{2,120})$/.exec(path);
    if (m?.[1] === 'b') { const b = await businessPage(m[2]!); return b ? done(claimStartDoc(b)) : GONE(); }
    if (m) return m[1] === 'd' ? done(claimKeyDoc(m[2]!)) : done(claimStepsDoc(m[2]!, await claimSteps(m[2]), m[1] === 'e'));
    if (path !== MINE && !path.startsWith(`${MINE}/`)) return GONE();
    if (!session) return fail('auth', 'Sign in to see your listings.', 401);
    const mine = await rpc<{ businesses: MyBusiness[]; requests: MyRequest[] }>('supply_mine', { p_session: session });
    if (path === MINE) return done(mineDoc(mine, origin()));
    if (path === `${MINE}/new`) return done(newDoc(mine.businesses));
    const i = mine.businesses.flatMap((b) => b.items).find((x) => `${MINE}/${x.id}` === path);
    return i ? done(editDoc(i)) : GONE();
  },
  'POST /listings/pick': async ({ req }) => {
    const s = str(await body(req)), a = readPick({ kind: s('kind'), where: s('where'), from: s('from'), to: s('to'), guests: s('guests') }, torontoToday());
    if (!a.from) return fail('bad_request', 'Pick your days first.', 400);
    const go = await pickFor(a);
    return go ? json({ ok: true, data: { go } }) : fail('refused', 'Nothing of this kind fits those days there. Try other days or another place.', 422);
  },
  'POST /listings/claim': async ({ req }) => {
    if (!(await visitorWithin('claim-app', 60, '15 minutes'))) return fail('rate', 'Too many tries. Wait a few minutes.', 429);
    const b = await body(req), s = str(b);
    if (b.step !== undefined) return claimStep(s, b.agree === true, b);
    const token = typeof b.token === 'string' && TOKEN.test(b.token) ? b.token : null;
    if (!token) return fail('bad_request', 'This link has ended. Ask for a new one on your business page.', 400);
    if (b.photos_off === true) { await rpc('supply_site_photos_off', { p_token: token }); return json({ ok: true, data: {} }); }
    if (b.remove === true) { await rpc('supply_remove_use', { p_token: token }); return json({ ok: true, data: {} }); }
    if (b.again === true) { mailLater((await rpc<{ send: ClaimMail | null }>('biz_claim_again', { p: { token, rate_key: await visitorRate() } })).send); return json({ ok: true, data: { said: W.againDone } }); }
    if (b.stop === true) { await rpc('biz_claim_stop', { p_token: token }); return json({ ok: true, data: { said: W.stopped } }); }
    // an app build from before the steps (0185) cannot show them
    if (b.open !== true) return fail('refused', 'Update BOOOK to the newest build, or open the link in your browser.', 422);
    // the app keeps the secret of the steps in the address of the screen: for a day, the email opens them again
    const r = await rpc<{ check?: boolean; session?: string }>('biz_claim_enter', { p: { token, hours: 24 } });
    return r.session ? json({ ok: true, data: { go: `/claim/s.${r.session}` } }) : json({ ok: true, data: { said: r.check ? W.check : W.taken } });
  },
  'POST /listings/claim-doc': async ({ req }) => {
    if (!(await visitorWithin('claim-doc', 10, '1 hour'))) return fail('rate', 'Too many tries. Wait a while.', 429);
    const form = await req.formData().catch(() => null), photo = ((form?.getAll('photos') ?? []) as unknown[]).find((x): x is File => x instanceof File && x.size > 0);
    if (!photo) return fail('bad_request', 'Choose or take a photo of the document.', 400);
    try { await saveClaimDoc(String(form!.get('id') ?? ''), photo); } catch (e) { if (e instanceof UploadProblem) return fail('refused', e.message, 422); throw e; }
    return json({ ok: true, data: { added: 1 } });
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
    const key = uploadKey(req.headers);
    let last: Record<string, unknown> = {};
    for (const file of key ? photos.slice(0, 1) : photos) last = await addOnce({ id: me!.id, customer: true }, { place: 'supply-photo', key, file, prefix: `supply/${id}`, forPublic: true },
      (saved) => rpc('supply_photo_add', { p_session: session, p: { item_id: id, ...saved, picked: picked(form!) } }));
    return json({ ok: true, data: { added: key ? 1 : photos.length, id: last.id } });
  },
  'GET /listings/photo/:id': async ({ id, session }) => {
    const f = id && UUID.test(id) ? await rpc<{ key: string; content_type: string } | null>('supply_photo_get', { p_id: id, p_session: session }) : null;
    const obj = f ? await fileStore()?.get(f.key) : null;
    if (!f || !obj) return fail('not_found', 'Not found.', 404);
    return new Response(obj.body as BodyInit, { headers: { 'content-type': f.content_type, 'cache-control': 'private, no-store', 'content-disposition': 'inline', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
  }
};
