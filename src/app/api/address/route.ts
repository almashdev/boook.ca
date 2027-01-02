import { rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { currentStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
// Address suggestions from our own table of Canadian addresses (0289), for a signed-in owner or staff. Nothing is asked of anyone else.
export async function GET(req: Request): Promise<Response> {
  const who = (await currentStaff())?.id ?? (await currentGuest())?.id;
  const say = (items: unknown, status = 200) => Response.json({ items }, { status, headers: { 'cache-control': 'private, no-store' } });
  if (!who) return say([], 401);
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 120);
  if (!(await rpc<boolean>('rate_check', { p_key: `address:${who}`, p_max: 600, p_window: '1 hour' }).catch(() => false))) return say([], 429);
  return say(await rpc('address_search', { p_q: q }));
}
