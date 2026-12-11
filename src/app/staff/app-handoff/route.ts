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
  // A signed-in person must confirm: a link alone never mints a code (an attacker's challenge could otherwise be bound).
  const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in to the BOOOK app</title><body style="font:16px system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem"><h1 style="font-size:1.4rem">Sign in the BOOOK app?</h1><p>You are signed in on this browser. Only continue if you just asked the app to sign in.</p><form method="post"><input type="hidden" name="c" value="${esc(challenge)}"><input type="hidden" name="state" value="${esc(state)}"><button style="min-height:44px;padding:0 1.25rem;font-size:1rem">Sign in the app</button></form></body>`;
  return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
}

export async function POST(req: Request): Promise<Response> {
  const form = await req.formData().catch(() => null);
  const challenge = form?.get('c'), state = String(form?.get('state') ?? '');
  if (!isChallenge(challenge) || !/^[A-Za-z0-9_-]{16,128}$/.test(state)) return refuse('This sign-in link is not valid. Start again in the app.');
  const staff = await currentStaff();
  if (!staff || staff.aal !== 'aal2') return refuse('Sign in again, then retry from the app.', 403);
  const code = await mintCode(staff, challenge);
  return new Response(null, { status: 303, headers: { location: `${SCHEME}?code=${code}&state=${state}`, 'cache-control': 'no-store, no-referrer', 'referrer-policy': 'no-referrer' } });
}
