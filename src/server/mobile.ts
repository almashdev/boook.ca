import 'server-only';
import { addressKey } from '@almash/kit/security';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { foldEmail, linkToken, MOBILE_API_VERSION, MOBILE_MIN_BUILD, readNotify } from '@/features/mobile/contract';
import { clientIp, env, origin, rateIp } from './env';
import { queueMail } from './mail';
import { uploadKey } from '@almash/kit/uploads/server';
import { UploadLater, UploadProblem } from './files';

// The native app's API (/api/m/v1, contract in src/features/mobile/contract.ts). Every answer is JSON and no-store.
// The person always comes from the bearer session; a customer id in a body or a query is never read.
import { HANDLERS as CONTENT } from './mobile/content';
import { HANDLERS as FLOWS } from './mobile/flows';
import { HANDLERS as ACCOUNT } from './mobile/account';
import { HANDLERS as STAFF } from './mobile/staff';
import { HANDLERS as ADMIN } from './mobile/admin';
import { HANDLERS as ATTEST } from './mobile/attest';
import { HANDLERS as LISTINGS } from './mobile/listings';
import { HANDLERS as GLANCE } from './mobile/glance';
import { HANDLERS as VOICE } from './mobile/voice';
import { makeDispatch } from './mobile/dispatch';
import { requireMobileAdmin } from './mobile/admin';
import { json, fail, body, S, type Handler, type Me } from './mobile/kit';
import { phoneSeen } from './mobile/device';
import { placeThumbs } from './public';
import { pictured } from './mobile/thumbs';
import { ownerTodo, type OwnerTodoIn } from '@/lib/owner-todo';
const HANDLERS: Record<string, Handler> = {
  ...CONTENT, ...FLOWS, ...ACCOUNT, ...STAFF, ...ADMIN, ...ATTEST, ...LISTINGS, ...GLANCE, ...VOICE,
  'GET /meta': async () => json({ ok: true, data: { version: MOBILE_API_VERSION, min_build: MOBILE_MIN_BUILD, site: origin(), help: `${origin()}/faq`, privacy: `${origin()}/privacy`, terms: `${origin()}/terms`, delete_account: `${origin()}/account` } }),
  'POST /auth/start': async ({ req }) => {
    const email = foldEmail((await body(req)).email);
    if (!email) return fail('bad_request', 'Type the email address you used for your stay.', 400);
    const r = await rpc<{ token: string; email: string; name: string | null } | null>('account_link_start', { p_email: email, p_rate_key: await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local') });
    // the same answer whether or not the address is known
    if (r) await queueMail(r.email, 'account_sign_in', { name: r.name, url: `/account-link/${r.token}?app=1` });
    return json({ ok: true, data: { sent: true } });
  },
  'POST /auth/link': async ({ req }) => {
    const b = await body(req), t = linkToken(b.link);
    if (!t) return fail('bad_request', 'That link is not a BOOOK sign-in link. Ask for a new one.', 400);
    const r = await rpc<{ session: string }>('account_link_use', { p_token: t, p_via: 'app' });
    await phoneSeen(r.session, b);
    return json({ ok: true, data: { token: r.session, expires_in_days: 30 } });
  },
  'POST /auth/sign-out': async (c) => { await rpc('account_end', S(c)); return json({ ok: true, data: {} }); },
  'GET /me': async (c) => {
    const [terms, checks, owner] = await Promise.all([rpc('account_terms_pending', S(c)).catch(() => null), rpc('account_data_checks', S(c)).catch(() => []), rpc<unknown>('owner_home', S(c)).then((o) => !!o).catch(() => false)]);
    return json({ ok: true, data: { ...c.me!, owner, terms_notice: terms, data_checks: checks } });
  },
  'GET /places': async () => json({ ok: true, data: await rpc('catalogue') }),
  'GET /places/:id': async ({ id }) => { const l = await rpc<Record<string, unknown> | null>('listing_page', { p_slug: id }); return l ? json({ ok: true, data: l }) : fail('not_found', 'This place is not available.', 404); },
  'GET /stays': async (c) => {
    const [stays, t] = await Promise.all([rpc<Array<{ slug: string }>>('account_stays', S(c)), placeThumbs(origin())]);
    return json({ ok: true, data: stays.map((s) => pictured(s, t.slug[s.slug])) });
  },
  'GET /stays/:id': async (c) => {
    const [stay, ops] = await Promise.all([rpc<Record<string, unknown> | null>('account_stay', { ...S(c), p_number: c.id }), rpc('account_stay_ops', { ...S(c), p_number: c.id }).catch(() => null)]);
    return stay ? json({ ok: true, data: { ...stay, ops } }) : fail('not_found', 'This stay is not yours or no longer exists.', 404);
  },
  'GET /owner': async (c) => {
    const o = await rpc<{ properties: Array<{ slug: string }>; upcoming?: Array<{ listing: string }> } | null>('owner_home', S(c)).catch(() => null);
    if (!o) return fail('not_found', 'This account has no properties with BOOOK.', 404);
    const t = await placeThumbs(origin());
    return json({ ok: true, data: { ...o, properties: o.properties.map((x) => pictured(x, t.slug[x.slug])), upcoming: o.upcoming?.map((x) => pictured(x, t.title[x.listing])), todo: ownerTodo(o as unknown as OwnerTodoIn) } });
  },
  'GET /updates': async (c) => json({ ok: true, data: await rpc('account_notices', S(c)) }),
  'GET /notifications': async (c) => json({ ok: true, data: await rpc('account_notify_prefs', S(c)) }),
  'POST /notifications': async (c) => { await rpc('account_notify_save', { ...S(c), p: readNotify(await body(c.req)) }); return json({ ok: true, data: {} }); },
  'POST /terms/ack': async (c) => {
    const id = Number((await body(c.req)).id);
    if (!Number.isInteger(id) || id <= 0) return fail('bad_request', 'Which notice? Refresh and try again.', 400);
    await rpc('account_terms_ack', { ...S(c), p_id: id }); return json({ ok: true, data: {} });
  },
  'POST /charges/answer': async (c) => {
    const b = await body(c.req);
    const charge = typeof b.charge === 'string' && /^BKC-\d{4,9}$/.test(b.charge) ? b.charge : null;
    if (!charge) return fail('bad_request', 'Which charge? Refresh and try again.', 400);
    await rpc('account_charge_answer', { ...S(c), p: { charge, agree: b.agree === true, answer: typeof b.answer === 'string' ? b.answer.slice(0, 2000) : '' } });
    return json({ ok: true, data: {} });
  },
  'POST /push': async (c) => {
    const b = await body(c.req);
    if (typeof b.token !== 'string' || b.token.length < 20) return fail('bad_request', 'This phone did not give an alert address. Try again.', 400);
    const ok = await rpc<boolean>('push_register', { p_token: b.token.slice(0, 4096), p_platform: b.platform === 'android' ? 'android' : 'ios', p_session: c.session });
    return ok ? json({ ok: true, data: {} }) : fail('refused', 'Alerts could not be turned on. Try again.', 422);
  },
  'POST /push/remove': async (c) => { const b = await body(c.req); if (typeof b.token === 'string') await rpc('push_forget', { p_token: b.token.slice(0, 4096), p_session: c.session }); return json({ ok: true, data: {} }); }
};
// Every route marked auth 'staff' is checked in makeDispatch (src/server/mobile/dispatch.ts) before its handler runs: the app's
// staff bearer session (staffFrom) or the break-glass sealed token, both read in requireMobileAdmin. The handlers still check roles.
export const handleMobile = makeDispatch({
  handlers: HANDLERS as never,
  me: (session) => rpc<Me | null>('account_me', { p_session: session }),
  staff: requireMobileAdmin,
  who: async (req) => (await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local')) ?? 'unknown',
  rateOk: (key, perMinute) => rpc<boolean>('rate_check', { p_key: key, p_max: perMinute, p_window: '1 minute' }).catch(() => false),
  ip: (req) => clientIp(req.headers),
  onError: (e, req) => {
    if (e instanceof UploadLater) return fail('refused', e.message, 503);
    if (e instanceof UploadProblem) return fail('refused', e.message, 422);
    // the app's upload queue tries again by itself when the database could not answer, and shows a refusal of a rule
    if (e instanceof DbRefusal && e.later && uploadKey(req.headers)) return fail('refused', e.message, 503);
    if (e instanceof SyntaxError || e instanceof RangeError) return fail('bad_request', 'That request could not be read.', 400);
    if (e instanceof DbRefusal) return fail('refused', e.message, 422);
    return null;
  }
});
