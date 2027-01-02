import { rpc } from '@/lib/db/repo';
import { addressKey } from '@almash/kit/security';
import { almash } from '@/server/almash-login';
import { env, rateIp } from '@/server/env';

// The hub sends the browser back here with a one-time code (src/server/almash-login.ts).
export const dynamic = 'force-dynamic';
export async function GET(req: Request): Promise<Response> {
  const key = addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local');
  if (key && !(await rpc<boolean>('rate_limit', { p_key: `almash:${key}`, p_max: 20, p_window: '1 minute' }))) return new Response('That is a lot of tries. Wait a minute, then try again.', { status: 429, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  return almash.callback(req);
}
