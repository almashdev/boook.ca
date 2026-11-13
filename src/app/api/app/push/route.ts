import { cookies } from 'next/headers';
import { isAppShell } from '@/lib/native/shell';
import { rpc } from '@/lib/db/repo';
import { GUEST_COOKIE } from '@/server/guest';
import { currentStaff } from '@/server/session';

// The store app hands over its phone alert token for the person who is signed in (a guest or a staff member). A call
// from a browser, or with nobody signed in, stores nothing.
export async function POST(req: Request): Promise<Response> {
  if (!isAppShell(req.headers.get('user-agent'))) return new Response(null, { status: 204 });
  const b = (await req.json().catch(() => ({}))) as { token?: unknown; platform?: unknown };
  if (typeof b.token !== 'string' || (b.platform !== 'ios' && b.platform !== 'android')) return Response.json({ ok: false }, { status: 400 });
  const staff = await currentStaff();
  const session = (await cookies()).get(GUEST_COOKIE)?.value ?? null;
  const ok = await rpc<boolean>('push_register', { p_token: b.token, p_platform: b.platform, p_session: staff ? null : session, p_staff: staff?.id ?? null }).catch(() => false);
  return Response.json({ ok }, { status: ok ? 200 : 401, headers: { 'cache-control': 'no-store' } });
}
