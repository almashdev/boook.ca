import { DbRefusal, rpc } from '@/lib/db/repo';
import { origin } from '@/server/env';
import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import { deviceLabel, isDeviceId } from '@/lib/device';
import { DEVICE_COOKIE, deviceCookie, guestCookie } from '@/server/guest';

export const dynamic = 'force-dynamic';
// The emailed sign-in link: works once, for 30 minutes. It starts the guest's session and opens their stays.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await params;
  const u = new URL(req.url), next = u.searchParams.get('next') ?? '';
  const to = (path: string) => new Response(null, { status: 303, headers: { location: origin() + path, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  if (!/^[a-f0-9]{64}$/.test(token)) return to('/account/sign-in');
  // a mail scanner's HEAD or prefetch must not use the link up
  if (req.headers.get('purpose') === 'prefetch' || req.headers.get('sec-purpose')?.includes('prefetch')) return new Response(null, { status: 204 });
  try {
    const ua = req.headers.get('user-agent') ?? '', had = (await cookies()).get(DEVICE_COOKIE)?.value, device = isDeviceId(had) ? had : randomBytes(16).toString('hex');
    const r = await rpc<{ session: string }>('account_link_use', { p_token: token, p_via: ua.includes('BoookApp/') ? 'app' : 'web', p_device: device, p_label: deviceLabel(ua) });
    const res = to(/^\/(account|owner)(\/[A-Za-z0-9/_-]*)?$/.test(next) ? next : '/account');
    res.headers.append('set-cookie', guestCookie(r.session));
    res.headers.append('set-cookie', deviceCookie(device));
    return res;
  } catch (e) { return to(e instanceof DbRefusal ? '/link-expired' : `/account/sign-in?error=${encodeURIComponent('That link did not work. Ask for a new one.')}`); }
}
