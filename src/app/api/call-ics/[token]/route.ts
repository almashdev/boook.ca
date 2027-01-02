import { buildIcs } from '@almash/kit/calendar';
import { CALL_TOKEN, type CallPage } from '@/lib/call-times';
import { rpc } from '@/lib/db/repo';
import { settings } from '@/server/public';

// "Add to my calendar" for a booked call (0283).
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await params;
  const [c, s] = await Promise.all([CALL_TOKEN.test(token) ? rpc<CallPage | null>('call_page', { p_token: token }) : null, settings()]);
  if (!c?.booked_at) return new Response('Not found', { status: 404 });
  const start = new Date(c.booked_at);
  return new Response(buildIcs({ method: 'PUBLISH', uid: `call-${token.slice(0, 16)}@boook.ca`, sequence: c.seq ?? 0, start, end: new Date(start.getTime() + c.minutes * 60_000), summary: 'Call from BOOOK',
    description: `We call you${c.phone ? ` at the number that ends in ${c.phone}` : ''}. To move or cancel it, open the link in our email.`, organizer: { name: 'BOOOK', email: s.contact_email }, prodId: '-//BOOOK//Calls//EN' }),
  { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="boook-call.ics"', 'cache-control': 'private, no-store' } });
}
