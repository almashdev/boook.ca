import { cookies } from 'next/headers';
import { exchangeCode, newSession, readFlowCookie, seal, setCookieHeader, verifyAssertion, HUB_UNAVAILABLE_MESSAGE } from '@almash/kit/sso';
import { rpc } from '@/lib/db/repo';
import { env, origin, SLUG } from '@/server/env';
import { HUB_ROLES, ROLE_MAP } from '@/server/session';
import { hubKeys, hubPost, jtiStore } from '@/server/sso';

export const dynamic = 'force-dynamic';
const refuse = (message: string, status = 403) => new Response(message, { status, headers: { 'cache-control': 'no-store', 'content-type': 'text/plain; charset=utf-8' } });

// Step 5 to 7: the state cookie is checked, the code is traded for the hub's assertion on the private network, the
// assertion is verified (signature, audience, age, nonce, one use, second step, known role) and the session starts.
export async function GET(req: Request): Promise<Response> {
  const u = new URL(req.url);
  const secret = env('SESSION_SECRET');
  if (!secret) return refuse('Staff sign-in is not set up yet.', 503);
  const flow = readFlowCookie((await cookies()).get(`__Host-${SLUG}_sso`)?.value, u.searchParams.get('state'));
  if (!flow) return refuse('This sign-in link has expired. Start again from the staff page.');
  const assertion = await exchangeCode(hubPost, u.searchParams.get('code') ?? '');
  if (!assertion) return refuse(HUB_UNAVAILABLE_MESSAGE, 503);
  const v = await verifyAssertion(assertion, { slug: SLUG, nonce: flow.nonce, roles: HUB_ROLES, jti: jtiStore, keys: hubKeys(), issuer: env('HUB_ISSUER'), minSfa: flow.minSfa });
  if (!v.ok) return refuse(v.reason === 'no_second_factor' ? 'Turn on two-step sign-in at the hub, then sign in again.' : v.reason === 'stale_second_factor' ? 'Confirm with your second step again, then retry.' : 'This sign-in could not be confirmed. Start again from the staff page.');
  const role = ROLE_MAP[v.claims.role];
  if (!role) return refuse('Your hub role has no access to this business.');
  try {
    await rpc('staff_sign_in', { p: { id: v.claims.sub, email: v.claims.email, name: v.claims.name || 'Staff', role, owner: v.claims.owner, sid: v.claims.sid } });
  } catch { return refuse('Your access to this business has ended.'); }
  const session = newSession({ sid: v.claims.sid, sub: v.claims.sub, role, functions: v.claims.functions, aal: v.claims.aal, sfa: v.claims.sfa, mv: v.claims.mv });
  const headers = new Headers({ location: origin() + flow.next, 'cache-control': 'no-store' });
  headers.append('set-cookie', setCookieHeader(SLUG, await seal(session, secret)));
  headers.append('set-cookie', `__Host-${SLUG}_sso=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  return new Response(null, { status: 302, headers });
}
