import 'server-only';
import { addressKey } from '@almash/kit/security';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { bearerToken, foldEmail, linkToken, matchRoute, MOBILE_API_VERSION, MOBILE_MIN_BUILD, readNotify, type MobileAnswer, type MobileRoute } from '@/features/mobile/contract';
import { clientIp, env, origin, rateIp } from './env';
import { queueMail } from './mail';

// The native app's API (/api/m/v1, contract in src/features/mobile/contract.ts). Every answer is JSON and no-store.
// The person always comes from the bearer session; a customer id in a body or a query is never read.
const MAX_BODY = 16 * 1024;
const json = <T,>(a: MobileAnswer<T>, status = 200) => Response.json(a, { status, headers: { 'cache-control': 'no-store', 'x-boook-mobile-api': String(MOBILE_API_VERSION) } });
const fail = (code: Extract<MobileAnswer<never>, { ok: false }>['code'], error: string, status: number) => json({ ok: false, code, error }, status);
async function body(req: Request): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > MAX_BODY) throw new RangeError('too big');
  const t = await req.text();
  if (t.length > MAX_BODY) throw new RangeError('too big');
  const v: unknown = t ? JSON.parse(t) : {};
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

type Me = { id: string; name: string | null; email: string; phone: string | null; kind: string };
type Ctx = { req: Request; url: URL; id: string | null; me: Me | null; session: string | null; ip: string | null };
const S = (c: Ctx) => ({ p_session: c.session! });
const HANDLERS: Record<string, (c: Ctx) => Promise<Response>> = {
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
    const t = linkToken((await body(req)).link);
    if (!t) return fail('bad_request', 'That link is not a BOOOK sign-in link. Ask for a new one.', 400);
    const r = await rpc<{ session: string }>('account_link_use', { p_token: t, p_via: 'app' });
    return json({ ok: true, data: { token: r.session, expires_in_days: 30 } });
  },
  'POST /auth/sign-out': async (c) => { await rpc('account_end', S(c)); return json({ ok: true, data: {} }); },
  'GET /me': async (c) => {
    const [terms, checks, owner] = await Promise.all([rpc('account_terms_pending', S(c)).catch(() => null), rpc('account_data_checks', S(c)).catch(() => []), rpc<unknown>('owner_home', S(c)).then((o) => !!o).catch(() => false)]);
    return json({ ok: true, data: { ...c.me!, owner, terms_notice: terms, data_checks: checks } });
  },
  'GET /places': async () => json({ ok: true, data: await rpc('catalogue') }),
  'GET /places/:id': async ({ id }) => { const l = await rpc<Record<string, unknown> | null>('listing_page', { p_slug: id }); return l ? json({ ok: true, data: l }) : fail('not_found', 'This place is not available.', 404); },
  'GET /stays': async (c) => json({ ok: true, data: await rpc('account_stays', S(c)) }),
  'GET /stays/:id': async (c) => {
    const [stay, ops] = await Promise.all([rpc<Record<string, unknown> | null>('account_stay', { ...S(c), p_number: c.id }), rpc('account_stay_ops', { ...S(c), p_number: c.id }).catch(() => null)]);
    return stay ? json({ ok: true, data: { ...stay, ops } }) : fail('not_found', 'This stay is not yours or no longer exists.', 404);
  },
  'GET /owner': async (c) => { const o = await rpc<Record<string, unknown> | null>('owner_home', S(c)).catch(() => null); return o ? json({ ok: true, data: o }) : fail('not_found', 'This account has no properties with BOOOK.', 404); },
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
const key = (r: MobileRoute) => `${r.method} ${r.path}`;

export async function handleMobile(req: Request, segments: string[]): Promise<Response> {
  const url = new URL(req.url);
  const m = matchRoute(req.method, `/${segments.join('/')}`);
  if (!m || !Object.hasOwn(HANDLERS, key(m.route))) return fail('not_found', 'Not found.', 404);
  const build = Number(req.headers.get('x-boook-build') ?? '0');
  if (build && build < MOBILE_MIN_BUILD) return fail('update_app', 'Update BOOOK to keep going.', 426);
  const session = bearerToken(req.headers.get('authorization'));
  const me = session ? await rpc<Me | null>('account_me', { p_session: session }).catch(() => null) : null;
  if (m.route.auth === 'guest' && !me) return fail('auth', 'Sign in again to continue.', 401);
  const ip = clientIp(req.headers);
  // one limit per operation (not per request), per person when signed in, else per address
  const who = me?.id ?? (await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local')) ?? 'unknown';
  if (!(await rpc<boolean>('rate_check', { p_key: `m:${key(m.route)}:${who}`, p_max: m.route.perMinute, p_window: '1 minute' }).catch(() => false))) return fail('rate', 'Too many requests. Wait a moment.', 429);
  try { return await HANDLERS[key(m.route)]!({ req, url, id: m.id, me, session: me ? session : null, ip }); }
  catch (e) {
    if (e instanceof SyntaxError || e instanceof RangeError) return fail('bad_request', 'That request could not be read.', 400);
    if (e instanceof DbRefusal) return fail('refused', e.message, 422);
    throw e;
  }
}
