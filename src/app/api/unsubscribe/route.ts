import { rpc } from '@/lib/db/repo';
import { unsubscribeValid } from '@/server/mail';

// One-click unsubscribe (RFC 8058): mail apps POST here; a person's click (GET) lands on the page that confirms it.
async function apply(req: Request): Promise<boolean> {
  const u = new URL(req.url);
  const e = u.searchParams.get('e') ?? '', t = u.searchParams.get('t') ?? '';
  if (!e || !t || !unsubscribeValid(e, t)) return false;
  await rpc('unsubscribe', { p_email: e });
  return true;
}
export async function POST(req: Request): Promise<Response> { return new Response(null, { status: (await apply(req)) ? 200 : 400 }); }
export async function GET(req: Request): Promise<Response> {
  const ok = await apply(req).catch(() => false);
  return Response.redirect(new URL(`/unsubscribe?done=${ok ? '1' : '0'}`, req.url), 303);
}
