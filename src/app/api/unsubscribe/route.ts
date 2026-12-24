import { rpc } from '@/lib/db/repo';
import { origin } from '@/server/env';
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
  // the site's own address, never the request's: behind the proxy the request carries the container's name
  return Response.redirect(`${origin()}/unsubscribe?done=${ok ? '1' : '0'}`, 303);
}
