import { currentStaff } from '@/server/session';
import { isChallenge, mintCode } from '@/server/mobile/staff/auth';

export const dynamic = 'force-dynamic';
const SCHEME = 'boook://staff-signin';
const refuse = (m: string, status = 400) => new Response(m, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

// Step 2 of staff sign-in for the app (docs/apps/staff-signin.md). The app opens this page in the system browser with a
// PKCE challenge and a state. A person who is not signed in goes through the site's own sign-in first (hub SSO, the
// second step, every check of src/app/sso/callback), and comes back here. The signed-in page then hands the app a
// one-time code (two minutes, once) on its own link scheme. `fresh=1` ignores the browser session and signs in again at
// the hub, for the app's step-up before money actions.
export async function GET(req: Request): Promise<Response> {
  const u = new URL(req.url);
  const challenge = u.searchParams.get('c'), state = u.searchParams.get('state') ?? '';
  if (!isChallenge(challenge) || !/^[A-Za-z0-9_-]{16,128}$/.test(state)) return refuse('This sign-in link is not valid. Start again in the app.');
  const fresh = u.searchParams.get('fresh') === '1';
  const staff = fresh && !u.searchParams.has('again') ? null : await currentStaff();
  if (!staff) {
    const next = `/staff/app-handoff?c=${challenge}&state=${state}${fresh ? '&fresh=1&again=1' : ''}`;
    return new Response(null, { status: 302, headers: { location: `/sso/start?next=${encodeURIComponent(next)}`, 'cache-control': 'no-store' } });
  }
  if (staff.aal !== 'aal2') return refuse('Turn on two-step sign-in at the hub, then sign in again.', 403);
  const code = await mintCode(staff, challenge);
  return new Response(null, { status: 302, headers: { location: `${SCHEME}?code=${code}&state=${state}`, 'cache-control': 'no-store, no-referrer', 'referrer-policy': 'no-referrer' } });
}
