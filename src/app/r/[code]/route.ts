import { safeNext } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { refCookie } from '@/server/referral';
import { settings } from '@/server/public';

export const dynamic = 'force-dynamic';
// A referral partner's link. A known, active code is kept on the device; the visitor lands on the home page (or the
// page in ?to=, on this site only). An unknown code still lands on the page, with nothing kept.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }): Promise<Response> {
  const { code } = await params;
  const to = safeNext(new URL(req.url).searchParams.get('to') ?? '/', '/');
  const headers: Record<string, string> = { location: to, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
  if (/^[a-z0-9]{4,24}$/.test(code) && (await rpc<boolean>('partner_code_ok', { p_code: code }).catch(() => false))) {
    const days = Number((await settings().catch(() => null) as { referral_cookie_days?: number } | null)?.referral_cookie_days ?? 30);
    headers['set-cookie'] = refCookie(code, Number.isFinite(days) && days > 0 ? days : 30);
  }
  return new Response(null, { status: 302, headers });
}
