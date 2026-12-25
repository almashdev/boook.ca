import { addressKey } from '@almash/kit/security';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { clientIp, env } from '@/server/env';
import { isBot } from '@almash/kit/track';
import { visitorKey } from '@/server/visitor';
import { nudgeFor, weekEnd, type QuoteLines } from '@/lib/quote-nudge';

// The price beside the request form: the same function the offer uses, so the guest sees the nights, the cleaning fee
// and each tax before sending. 120 an hour per address.
// The place and the dates are kept under the visitor's daily key (0148), so Sales can see that dates were picked and nothing was sent.
async function picked(req: Request, slug: string, a: string, b: string, refused: boolean): Promise<void> {
  if (isBot(req.headers.get('user-agent'))) return;
  const visitor = await visitorKey(req.headers);
  if (visitor) await rpc('track', { p: { visitor, kind: 'dates_picked', path: `/book/${slug}`, detail: { listing: slug, check_in: a, check_out: b, refused } } }).catch(() => undefined);
}
export async function GET(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const slug = q.get('listing') ?? '', a = q.get('check_in') ?? '', b = q.get('check_out') ?? '', guests = Number(q.get('guests') ?? '1');
  if (!/^[a-z0-9][a-z0-9-]{1,99}$/.test(slug) || !/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return Response.json({ error: 'Pick your dates.' }, { status: 400 });
  const key = await addressKey(clientIp(req.headers), env('VISITOR_SALT') ?? 'local');
  if (!(await rpc<boolean>('rate_check', { p_key: `quote:${key ?? 'none'}`, p_max: 120, p_window: '1 hour' }).catch(() => false))) return Response.json({ error: 'Please wait a moment and try again.' }, { status: 429 });
  try {
    const g = Number.isInteger(guests) && guests > 0 ? guests : 1;
    const r = await rpc<Record<string, unknown> | null>('quote_public', { p_slug: slug, p_in: a, p_out: b, p_guests: g });
    // REQ-103: 1 to 3 more nights reach the weekly stay price: quote that stay too (a refusal means no nudge)
    const w = r && weekEnd(a, b);
    const week = w ? await rpc<QuoteLines | null>('quote_public', { p_slug: slug, p_in: a, p_out: w, p_guests: g }).catch(() => null) : null;
    if (r) r.nudge = nudgeFor(a, b, r as unknown as QuoteLines, week);
    if (r && r.free === false) r.open = await rpc('next_open_dates', { p_slug: slug, p_in: a, p_out: b }).catch(() => []);
    if (r) await picked(req, slug, a, b, false);
    return r ? Response.json(r, { headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'not found' }, { status: 404 });
  } catch (e) {
    if (e instanceof DbRefusal && e.shown) await picked(req, slug, a, b, true);
    return Response.json({ error: e instanceof DbRefusal ? e.message : 'The price could not be worked out. Please try again.' }, { status: 400 });
  }
}
