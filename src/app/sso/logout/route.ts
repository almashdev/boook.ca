import { clearCookieHeader } from '@almash/kit/sso';
import { rpc } from '@/lib/db/repo';
import { origin, SLUG } from '@/server/env';
import { currentStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
export async function POST(): Promise<Response> {
  const s = await currentStaff();
  if (s) await rpc('session_end', { p_sid: s.sid, p_reason: 'sign_out' }).catch(() => undefined);
  return new Response(null, { status: 303, headers: { location: origin() + '/', 'set-cookie': clearCookieHeader(SLUG), 'cache-control': 'no-store' } });
}
