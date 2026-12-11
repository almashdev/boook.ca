import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// The native Search Console connect (the site's cookie flow is src/app/admin/seo/connect and callback). The state sent
// to Google is signed with the server secret and names the Admin session that asked, so the callback can find that
// session again without a cookie. It lives 10 minutes and is spent once (the caller spends the nonce). No token ever
// reaches the app: Google's code is traded on the server and the app only gets a deep link with a short result word.
export const GSC_STATE_PREFIX = 'n1.';
export const GSC_STATE_MINUTES = 10;
export const GSC_DEEP_LINK = 'boook://admin-seo-connected';
export type GscBind = { staff: string; sid: string; th: string };
export type GscState = GscBind & { nonce: string; exp: number };
export type GscResult = 'ok' | 'failed' | 'scope' | 'vault';

const mac = (secret: string, body: string) => createHmac('sha256', secret).update(`gsc-native\n${body}`).digest('base64url');

export function mintGscState(secret: string, bind: GscBind, now = Date.now()): GscState & { state: string } {
  const s: GscState = { ...bind, nonce: randomBytes(18).toString('base64url'), exp: Math.floor(now / 1000) + GSC_STATE_MINUTES * 60 };
  const body = Buffer.from(JSON.stringify(s)).toString('base64url');
  return { ...s, state: `${GSC_STATE_PREFIX}${body}.${mac(secret, body)}` };
}
/** The state Google sent back, or null when it is not ours, was changed, or has expired. */
export function readGscState(secret: string, state: unknown, now = Date.now()): GscState | null {
  if (typeof state !== 'string' || !state.startsWith(GSC_STATE_PREFIX) || state.length > 1000) return null;
  const [body, sig, extra] = state.slice(GSC_STATE_PREFIX.length).split('.');
  if (!body || !sig || extra !== undefined) return null;
  const want = Buffer.from(mac(secret, body)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString()) as Partial<GscState>;
    if (typeof s.staff !== 'string' || typeof s.sid !== 'string' || typeof s.th !== 'string' || typeof s.nonce !== 'string' || typeof s.exp !== 'number') return null;
    return s.exp >= Math.floor(now / 1000) ? (s as GscState) : null;
  } catch { return null; }
}
export const gscDeepLink = (r: GscResult): string => `${GSC_DEEP_LINK}?gsc=${r}`;
