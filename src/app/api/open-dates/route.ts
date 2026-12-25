import { addressKey } from '@almash/kit/security';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { clientIp, env } from '@/server/env';

// The marketplace's date filter: the places with a taken night between two dates. 240 an hour per address.
export async function GET(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams, from = q.get('from') ?? '', to = q.get('to') ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return Response.json({ error: 'Pick your dates.' }, { status: 400 });
  const key = await addressKey(clientIp(req.headers), env('VISITOR_SALT') ?? 'local');
  if (!(await rpc<boolean>('rate_check', { p_key: `opendates:${key ?? 'none'}`, p_max: 240, p_window: '1 hour' }).catch(() => false))) return Response.json({ error: 'Please wait a moment and try again.' }, { status: 429 });
  try { return Response.json({ taken: await rpc<string[]>('taken_slugs', { p_in: from, p_out: to }) }, { headers: { 'cache-control': 'no-store' } }); }
  catch (e) { return Response.json({ error: e instanceof DbRefusal ? e.message : 'The calendars could not be read. Please try again.' }, { status: 400 }); }
}
