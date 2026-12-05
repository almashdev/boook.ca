import { addressKey } from '@almash/kit/security';
import { airwallexConfirm } from '@almash/kit/payments';
import { rpc } from '@/lib/db/repo';
import { env, rateIp } from '@/server/env';
import { airwallexOnly } from '@/server/airwallex';

// What Airwallex's Drop-in reported in the browser (features/pay/AirwallexCard.tsx). Nothing is trusted from the browser:
// the kit reads the payment again from Airwallex before it counts; the card form then settles the stay or tip.
// Cross-site posts are refused by the proxy before this runs.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const a = airwallexOnly();
  if (!a) return Response.json({ ok: false, error: 'Airwallex is not the card processor' }, { status: 409 });
  const key = await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local');
  if (!(await rpc<boolean>('rate_check', { p_key: `airwallex-confirm:${key ?? 'none'}`, p_max: 60, p_window: '1 hour' }).catch(() => false))) return Response.json({ ok: false, error: 'Too many tries. Wait a while.' }, { status: 429 });
  const r = await airwallexConfirm(a, await req.text());
  return Response.json(r.body, { status: r.status });
}
