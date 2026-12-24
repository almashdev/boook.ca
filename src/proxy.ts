import { NextResponse, type NextRequest } from 'next/server';
import { cspHeader, newNonce, createShield, shieldResponse, crossSiteWriteRefused, crossSiteRefusal, unusedFrameworkPath, AI_CRAWLER, DEFAULT_PORTAL_SEGMENTS, isSearchCrawler } from '@almash/kit/security';
import { applyCheck, cookieName, open, seal, setCookieHeader, clearCookieHeader, standing, type CheckReply } from '@almash/kit/sso';
import { signRequest } from '@almash/kit/internal';
import { rateAddress, clientIpFrom } from '@/lib/identity';
import { createCrowd, GRID_PAGE, RETRY_AFTER_S } from '@/lib/crowd-local/crowd';
import { SCHEMA_HEADER, SCHEMA_MARKER } from '@/lib/schema-marker';

// Runs before every request (Node): the cross-site write guard, the bot shield, the per-request nonce content
// security policy, the schema header, and for staff pages the 5 minute hub check with its grace period.
const SLUG = 'boook';
const { shield } = createShield({ portalSegments: [...DEFAULT_PORTAL_SEGMENTS, 'my-request', 'unsubscribe', 'break-glass', 'offer', 'pay', 'account-link', 'owner'], queryViewPattern: /^\/(book|rentals)(\/|$)/ });
const base = { [SCHEMA_HEADER]: SCHEMA_MARKER };
const crowd = createCrowd();

async function hubCheck(sid: string): Promise<CheckReply | null> {
  const hub = process.env.HUB_INTERNAL_URL, keyId = process.env.HUB_KEY_ID, secret = process.env.HUB_KEY_SECRET;
  if (!hub || !keyId || !secret) return null;
  try {
    const body = JSON.stringify({ sid, biz: SLUG });
    const r = await fetch(`${hub.replace(/\/$/, '')}/internal/v1/sso/check`, { method: 'POST', body, signal: AbortSignal.timeout(3000),
      headers: { 'content-type': 'application/json', ...signRequest({ keyId, secret, method: 'POST', pathAndQuery: '/internal/v1/sso/check', body }) } });
    return r.ok ? ((await r.json()) as CheckReply) : null;
  } catch { return null; }
}

export async function proxy(req: NextRequest): Promise<Response> {
  const { pathname } = req.nextUrl;
  if (unusedFrameworkPath(pathname)) return new Response('Not found', { status: 404, headers: base });
  // Behind Caddy the request's own address is the container's (boook-web:3000), never the site's: the host the visitor used is
  // X-Forwarded-Host (set by Caddy from the host it answered for). Comparing the Origin with the container's address refused
  // every browser POST on the live site (game, forms, chat, tracking).
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host;
  if (crossSiteWriteRefused(req.method, `${req.nextUrl.protocol}//${host}${pathname}`, req.headers.get('origin'), req.headers.get('sec-fetch-site'))) return crossSiteRefusal(base);
  const s = shield(req.method, req.url, req.headers.get('user-agent'));
  if (s.kind !== 'pass') return shieldResponse(s, base);
  // a scraper on the big page trees waits, everyone else goes on (lib/crowd-local)
  if (GRID_PAGE.test(pathname) && (req.method === 'GET' || req.method === 'HEAD') && !req.headers.has('rsc')) {
    const ua = req.headers.get('user-agent') ?? '';
    const verdict = crowd({ address: rateAddress(clientIpFrom((n) => req.headers.get(n)), process.env.APP_ENV === 'production'), crawler: isSearchCrawler(ua) || AI_CRAWLER.test(ua) || ua.startsWith('BOOOK-App/'),
      browser: ua.startsWith('Mozilla/'), secFetch: req.headers.has('sec-fetch-mode'), cookie: req.cookies.size > 0, now: Date.now() });
    if (verdict !== 'pass') return new Response('Too many pages at once. Please try again in a minute.', { status: 429, headers: { ...base, 'retry-after': String(RETRY_AFTER_S), 'cache-control': 'no-store', 'content-type': 'text/plain; charset=utf-8', 'x-boook-crowd': verdict } });
  }

  // guest and owner pages need the guest session: no session cookie at all is a real 307 to sign-in here (the account
  // and owner layouts check the session itself, above their skeletons' Suspense boundaries)
  if (/^\/(account|owner)(\/[^.]*)?$/.test(pathname) && !pathname.startsWith('/account/sign-in') && pathname !== '/owner/not-yet' && !req.cookies.has('__Host-boook_guest')) {
    const u = req.nextUrl.clone(); u.pathname = '/account/sign-in'; u.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(u, { status: 307, headers: base });
  }
  const nonce = newNonce();
  // the card processor's script and frames (Airwallex's Drop-in by default in production) are allowed only on the card page, for the processor in use
  const card = pathname.startsWith('/pay/card/') ? (process.env.PAYMENTS_PROVIDER ?? (process.env.NODE_ENV === 'production' ? 'airwallex' : '')) : '';
  const csp = cspHeader(nonce, { turnstile: true, airwallex: card === 'airwallex', upgrade: req.nextUrl.protocol === 'https:' });
  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', csp);
  headers.set('x-path', pathname);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy', csp);
  res.headers.set(SCHEMA_HEADER, SCHEMA_MARKER);

  // staff pages: ask the hub every 5 minutes whether the person is still active; 30 minutes of grace when it is silent
  if (pathname === '/staff' || pathname.startsWith('/staff/') || pathname === '/admin' || pathname.startsWith('/admin/')) {
    const secret = process.env.SESSION_SECRET;
    const session = secret ? await open(req.cookies.get(cookieName(SLUG))?.value, secret).catch(() => null) : null;
    if (session && secret && standing(session, false).state === 'check') {
      const reply = await hubCheck(session.sid);
      if (reply) {
        const next = applyCheck(session, reply);
        res.headers.append('set-cookie', next ? setCookieHeader(SLUG, await seal(next, secret), Math.max(1, next.exp - Math.floor(Date.now() / 1000))) : clearCookieHeader(SLUG));
      } else if (standing(session, false, undefined, false).state === 'ended') res.headers.append('set-cookie', clearCookieHeader(SLUG));
    }
  }
  return res;
}

export const config = { matcher: ['/((?!_next/static|favicon.ico|icon|apple-icon.png).*)'] };
