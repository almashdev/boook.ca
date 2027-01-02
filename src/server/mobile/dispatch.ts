import { bearerToken, matchRoute, MOBILE_API_VERSION, MOBILE_MIN_BUILD, type MobileRoute } from '../../features/mobile/contract.ts';

// The /api/m/v1 dispatcher, with everything it needs from the server passed in so node --test can run it (src/server/mobile.ts
// wires the real database, hub and handlers). One rule lives here for every route: a route marked auth 'staff' never reaches
// its handler without a valid staff session, whatever the handler does itself; a 'guest' route needs an account session.
type Obj = Record<string, unknown>;
export type DispatchCtx = { req: Request; url: URL; id: string | null; me: Obj | null; session: string | null; ip: string | null };
export interface DispatchDeps {
  handlers: Record<string, (c: DispatchCtx) => Promise<Response>>;
  me: (session: string) => Promise<(Obj & { id: string }) | null>;
  /** The staff session behind the request: the app's bearer session, or the break-glass sealed token. Null when there is none. */
  staff: (req: Request) => Promise<unknown | null>;
  who: (req: Request) => Promise<string>;
  rateOk: (key: string, perMinute: number) => Promise<boolean>;
  ip: (req: Request) => string | null;
  /** Maps a thrown error to a response, or null to rethrow. */
  onError: (e: unknown, req: Request) => Response | null;
}
const H = { 'cache-control': 'no-store', 'x-boook-mobile-api': String(MOBILE_API_VERSION) };
const fail = (code: string, error: string, status: number) => Response.json({ ok: false, code, error }, { status, headers: H });
export const routeKey = (r: MobileRoute) => `${r.method} ${r.path}`;

export function makeDispatch(d: DispatchDeps) {
  return async function handle(req: Request, segments: string[]): Promise<Response> {
    const url = new URL(req.url);
    const m = matchRoute(req.method, `/${segments.join('/')}`);
    if (!m || !Object.hasOwn(d.handlers, routeKey(m.route))) return fail('not_found', 'Not found.', 404);
    const build = Number(req.headers.get('x-boook-build') ?? '0');
    if (build && build < MOBILE_MIN_BUILD) return fail('update_app', 'Update BOOOK to keep going.', 426);
    const session = bearerToken(req.headers.get('authorization'));
    const me = session && m.route.auth !== 'staff' ? await d.me(session).catch(() => null) : null;
    if (m.route.auth === 'guest' && !me) return fail('auth', 'Sign in again to continue.', 401);
    if (me?.view && req.method !== 'GET') return fail('refused', 'You are only looking. Nothing was changed.', 403);   // an Admin's look (0290)
    if (m.route.auth === 'staff' && !(await d.staff(req).catch(() => null))) return fail('auth', 'Sign in again to continue.', 401);
    // one limit per operation (not per request), per person when signed in, else per address
    const who = (me?.id as string | undefined) ?? (await d.who(req));
    if (!(await d.rateOk(`m:${routeKey(m.route)}:${who}`, m.route.perMinute))) return fail('rate', 'Too many requests. Wait a moment.', 429);
    try { return await d.handlers[routeKey(m.route)]!({ req, url, id: m.id, me, session: me ? session : null, ip: d.ip(req) }); }
    catch (e) { const r = d.onError(e, req); if (r) return r; throw e; }
  };
}
