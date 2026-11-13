import { buildIcal } from '@/lib/ical';
import { rpc } from '@/lib/db/repo';

// "Add to calendar" for the guest: their own stay as one all-day event. No address in the file.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await params;
  if (!/^[a-f0-9]{32,80}$/.test(token)) return new Response('Not found', { status: 404 });
  const r = await rpc<{ number: string; status: string; check_in: string; check_out: string; listing: { title: string } } | null>('my_request', { p_token: token });
  if (!r || !['confirmed', 'checked_in'].includes(r.status)) return new Response('Not found', { status: 404 });
  return new Response(buildIcal('BOOOK', [{ uid: `stay-${r.number}@boook.ca`, from: r.check_in, to: r.check_out, summary: `BOOOK stay: ${r.listing.title}` }]),
    { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="boook-${r.number}.ics"`, 'cache-control': 'private, no-store' } });
}
