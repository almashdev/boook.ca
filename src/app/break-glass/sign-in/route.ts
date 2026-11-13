import { newSession, seal, setCookieHeader } from '@almash/kit/sso';
import { addressKey } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { breakGlassSignIn } from '@/server/break-glass';
import { clientIp, env, origin, SLUG } from '@/server/env';

const LIFETIME_S = 30 * 60;
const back = (message: string) => new Response(null, { status: 303, headers: { location: `${origin()}/break-glass?error=${encodeURIComponent(message)}`, 'cache-control': 'no-store' } });
// Ten tries an hour per address before the account's own lock (five wrong tries, 15 minutes). The session lasts 30
// minutes, carries the second step and ends as soon as the hub answers again.
export async function POST(req: Request): Promise<Response> {
  const secret = env('SESSION_SECRET');
  if (!secret) return back('Sign-in is not set up yet.');
  const key = await addressKey(clientIp(req.headers), env('VISITOR_SALT') ?? 'local');
  if (!(await rpc<boolean>('rate_check', { p_key: `breakglass:${key ?? 'none'}`, p_max: 10, p_window: '1 hour' }).catch(() => false))) return back('Too many tries. Wait an hour.');
  const f = await req.formData().catch(() => null);
  const password = String(f?.get('password') ?? ''), code = String(f?.get('code') ?? '');
  if (!password || password.length > 200 || !code) return back('Type the password and the code.');
  const r = await breakGlassSignIn(password, code);
  if (!r.ok) return back(r.message);
  const now = Math.floor(Date.now() / 1000);
  const session = { ...newSession({ sid: r.sid, sub: r.staffId, role: 'admin', functions: [], aal: 'aal2', sfa: now, mv: 0 }, now), exp: now + LIFETIME_S };
  return new Response(null, { status: 303, headers: { location: `${origin()}/admin/health`, 'cache-control': 'no-store', 'set-cookie': setCookieHeader(SLUG, await seal(session, secret), LIFETIME_S) } });
}
