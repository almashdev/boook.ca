import { DbRefusal } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { startTip } from '@/server/tips';

export const dynamic = 'force-dynamic';
// The guest leaves a tip for the cleaning team (10, 15, 20 percent of the nights, or their own amount): card checkout.
export async function POST(req: Request): Promise<Response> {
  const f = await req.formData().catch(() => null);
  const number = String(f?.get('number') ?? '');
  if (!/^BK-\d{4,9}$/.test(number)) return new Response('Not found', { status: 404 });
  const back = `/account/stays/${number}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${back}?${q}#tip`, 'cache-control': 'no-store' } });
  const g = await currentGuest();
  if (!g) return new Response(null, { status: 303, headers: { location: `/account/sign-in?next=${encodeURIComponent(back)}` } });
  const pct = String(f!.get('pct') ?? '');
  try {
    const r = await startTip(g.session, { number, pct: /^\d{1,3}$/.test(pct) ? Number(pct) : null, amount: String(f!.get('amount') ?? ''), note: String(f!.get('note') ?? '') });
    return new Response(null, { status: 303, headers: { location: r.url, 'cache-control': 'no-store' } });
  } catch (e) {
    if (e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
    if (e instanceof Error && e.message === 'not-open') return go(`error=${encodeURIComponent('Card payment is not open yet. Thank you for the thought.')}`);
    throw e;
  }
}
