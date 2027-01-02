import { DbRefusal } from '@/lib/db/repo';
import { lookCookie, lookOver } from '@/lib/look';
import { origin } from '@/server/env';
import { asSelf, realStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
type Started = { token: string; path: string; minutes: number };
// Start or close a look (0290). The Admin's own sign-in is not touched: the look has a cookie of its own.
export async function POST(req: Request): Promise<Response> {
  const go = (to: string, cookie?: string) => new Response(null, { status: 303, headers: { location: origin() + to, 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) } });
  const staff = await realStaff();
  if (!staff) return go('/sso/start?next=/staff/accounts', lookOver);
  const f = await req.formData().catch(() => new FormData()), v = (k: string) => { const x = f.get(k); return typeof x === 'string' ? x : ''; };
  try {
    if (v('end')) { await asSelf(staff, 'admin_do', 'view_end'); return go('/staff/accounts', lookOver); }
    const r = await asSelf<Started>(staff, 'admin_do', 'view_start', { customer_id: v('customer_id'), partner_id: v('partner_id'), role: v('role'), sid: staff.sid });
    return go(r.path, lookCookie(v('role') ? 'role' : 'person', r.token, r.minutes * 60));
  } catch (e) {
    if (!(e instanceof DbRefusal)) throw e;
    return go(`/staff/accounts?error=${encodeURIComponent(e.message)}`, lookOver);
  }
}
