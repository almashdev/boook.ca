import { addressKey } from '@almash/kit/security';
import { helcimConfirm } from '@almash/kit/payments';
import { rpc } from '@/lib/db/repo';
import { env, rateIp } from '@/server/env';
import { helcimOnly } from '@/server/helcim';

// What the HelcimPay.js card window reported in the browser (features/pay/HelcimCard.tsx), for the payment of its checkout
// session (ported from EJAR). The kit checks the answer's hash with the session's secret (kept on this server) and reads
// the transaction again from Helcim before the payment counts; the card form then settles the stay or tip.
// Cross-site posts are refused by the proxy before this runs.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const h = helcimOnly();
  if (!h) return Response.json({ ok: false, error: 'Helcim is not the card processor' }, { status: 409 });
  const key = await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local');
  if (!(await rpc<boolean>('rate_check', { p_key: `helcim-confirm:${key ?? 'none'}`, p_max: 60, p_window: '1 hour' }).catch(() => false))) return Response.json({ ok: false, error: 'Too many tries. Wait a while.' }, { status: 429 });
  const r = await helcimConfirm(h, await req.text());
  return Response.json(r.body, { status: r.status });
}
