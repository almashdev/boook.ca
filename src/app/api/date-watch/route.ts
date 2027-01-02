import { addressKey } from '@almash/kit/security';
import { foldEmail } from '@/features/mobile/contract';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { rateAddress } from '@/lib/identity';
import { clientIp, env, isProduction } from '@/server/env';
import { GUEST_COOKIE } from '@/server/guest';

// "Tell me when these dates open": a visitor leaves an email for a place and dates that are taken. The database checks
// the dates, limits it (10 an hour per address, 10 open waits per email) and sends one email when the nights are available.
export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();
  let b: Record<string, unknown>;
  try { b = raw.length <= 2000 ? (JSON.parse(raw) as Record<string, unknown>) : {}; } catch { b = {}; }
  const s = (k: string, n: number) => (typeof b?.[k] === 'string' ? (b[k] as string).slice(0, n) : '');
  const key = await addressKey(rateAddress(clientIp(req.headers), isProduction()), env('VISITOR_SALT') ?? 'local');
  const session = new RegExp(`(?:^|;\\s*)${GUEST_COOKIE}=([a-f0-9]{64})(?:;|$)`).exec(req.headers.get('cookie') ?? '')?.[1] ?? null;
  try { return Response.json(await rpc('date_watch_add', { p: { listing: s('listing', 100), check_in: s('check_in', 10), check_out: s('check_out', 10), email: foldEmail(b?.email) }, p_rate_key: key, p_session: session }), { headers: { 'cache-control': 'no-store' } }); }
  catch (e) { return Response.json({ error: e instanceof DbRefusal ? e.message : 'We could not save that. Please try again.' }, { status: e instanceof DbRefusal ? 422 : 503 }); }
}
