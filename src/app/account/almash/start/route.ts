import { almash } from '@/server/almash-login';

// "Continue with your Almash account": off to the hub, with a state and a nonce in a cookie of this browser.
export const dynamic = 'force-dynamic';
export function GET(req: Request): Promise<Response> {
  const u = new URL(req.url);
  u.searchParams.delete('app');   // the phone app has its own sign-in and no page that takes this answer
  return almash.start(new Request(u, { headers: req.headers }));
}
