import { buildIcal, type IcalEvent } from '@/lib/ical';
import { rpc } from '@/lib/db/repo';

// The calendar a listing site reads (Airbnb, VRBO): this listing's confirmed stays and manual blocks as busy days, with
// no guest names. The address carries the listing's private token.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  const token = (await params).token.replace(/\.ics$/, '');
  if (!/^[a-f0-9]{64}$/.test(token)) return new Response('Not found', { status: 404 });
  const cal = await rpc<{ name: string; events: IcalEvent[] } | null>('ical_export', { p_token: token });
  if (!cal) return new Response('Not found', { status: 404 });
  return new Response(buildIcal(cal.name, cal.events), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=300', 'x-robots-tag': 'noindex' } });
}
