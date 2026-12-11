import { beginSignIn } from '@almash/kit/sso';
import { env, SLUG } from '@/server/env';

export const dynamic = 'force-dynamic';
// Step 1 of staff sign-in: a state and nonce in a short cookie, then off to the hub.
export async function GET(req: Request): Promise<Response> {
  const hub = env('HUB_PUBLIC_URL');
  if (!hub) return new Response('Staff sign-in is not set up yet.', { status: 503 });
  const q = new URL(req.url).searchParams;
  const f = beginSignIn({ slug: SLUG, hubPublicUrl: hub, next: q.get('next'), fresh: q.get('fresh') === '1' });
  return new Response(null, { status: 302, headers: { location: f.url, 'set-cookie': f.cookie, 'cache-control': 'no-store' } });
}
