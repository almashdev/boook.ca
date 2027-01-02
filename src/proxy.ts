import { NextResponse, type NextRequest } from 'next/server';
import { cspHeader, newNonce, createShield, shieldResponse, crossSiteWriteRefused, crossSiteRefusal, unusedFrameworkPath, AI_CRAWLER, DEFAULT_PORTAL_SEGMENTS, isCrawler, isSearchCrawler } from '@almash/kit/security';
import { cookieName, open, seal, setCookieHeader, clearCookieHeader, type CheckReply } from '@almash/kit/sso';
import { signRequest } from '@almash/kit/internal';
import { rateAddress, clientIpFrom } from '@/lib/identity';
import { createCrowd, GRID_PAGE, WAIT_PAGE, waitHeaders } from '@/lib/crowd-local/crowd';
import { SCHEMA_HEADER, SCHEMA_MARKER } from '@/lib/schema-marker';
import { LOOK_COOKIE, LOOK_ONLY, lookRefuses } from '@/lib/look';
import { asksStaff, staffCookieNow, withCookie } from '@/server/staff-standing';

// Runs before every request (Node): the cross-site write guard, the bot shield, the per-request nonce content
// security policy, the schema header, and for staff pages and calls the 5 minute hub check with its grace period.
const SLUG = 'boook';
const { shield } = createShield({ portalSegments: [...DEFAULT_PORTAL_SEGMENTS, 'my-request', 'unsubscribe', 'break-glass', 'offer', 'invoice', 'pay', 'account-link', 'account-email', 'claim', 'call', 'sign', 'owner'], queryViewPattern: /^\/(book|rentals)(\/|$)/ });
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
  // an Admin who looks at an account or as another role changes nothing (the database refuses it as well)
  if (lookRefuses(req.method, pathname, req.cookies.get(LOOK_COOKIE)?.value)) return pathname.startsWith('/api/') ? Response.json({ ok: false, error: LOOK_ONLY }, { status: 403, headers: base })
    : new Response(`${LOOK_ONLY} Close the look on the bar of the page to work as yourself.`, { status: 403, headers: { ...base, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  const s = shield(req.method, req.url, req.headers.get('user-agent'));
  if (s.kind !== 'pass') return shieldResponse(s, base);
  // a scraper on the big page trees waits, everyone else goes on (lib/crowd-local)
  if (GRID_PAGE.test(pathname) && (req.method === 'GET' || req.method === 'HEAD')) {
    const ua = req.headers.get('user-agent') ?? '';
    const verdict = crowd({ address: rateAddress(clientIpFrom((n) => req.headers.get(n)), process.env.APP_ENV === 'production'), crawler: isCrawler(ua) || isSearchCrawler(ua) || AI_CRAWLER.test(ua) || /^BOOOK-App\/|\bBoookApp\//.test(ua),
      browser: ua.startsWith('Mozilla/'), secFetch: req.headers.has('sec-fetch-dest'), cookie: req.cookies.size > 0, now: Date.now() });
    if (verdict !== 'pass') return new Response(WAIT_PAGE, { status: 429, headers: { ...base, ...waitHeaders(verdict), 'x-boook-crowd': verdict } });
  }

  // guest and owner pages need the guest session: no session cookie at all is a real 307 to sign-in here (the account
  // and owner layouts check the session itself, above their skeletons' Suspense boundaries). The Almash login's two routes run signed out.
  if (/^\/(account|owner)(\/[^.]*)?$/.test(pathname) && !pathname.startsWith('/account/sign-in') && !pathname.startsWith('/account/almash/') && pathname !== '/owner/not-yet' && !req.cookies.has('__Host-boook_guest') && !req.cookies.has(LOOK_COOKIE)) {
    const u = req.nextUrl.clone(); u.pathname = '/account/sign-in'; u.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(u, { status: 307, headers: base });
  }
  const nonce = newNonce();
  // the card processor's script and frames (Airwallex's Drop-in by default in production) are allowed only on the card page, for the processor in use
  const card = pathname.startsWith('/pay/card/') ? (process.env.PAYMENTS_PROVIDER ?? (process.env.NODE_ENV === 'production' ? 'airwallex' : '')) : '';
  // the PDF pages: pdf.js reads some scanned pictures (JPEG 2000) with WebAssembly. Without it such a page shows blank.
  const wasm = /^\/((sign|vendor\/pdfjs)\/|staff\/documents(\/|$))/.test(pathname) || pathname === '/staff/supplier-prices';
  const csp = cspHeader(nonce, { turnstile: true, wasm, airwallex: card === 'airwallex', upgrade: req.nextUrl.protocol === 'https:' });
  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', csp);
  headers.set('x-path', pathname);
  headers.set('x-search', req.nextUrl.search);   // the sign-in brings a person back to the exact conversation, not only to the page

  // staff: ask the hub every 5 minutes whether the person is still active; 30 minutes of grace when it is silent. The answer
  // holds for this very request: an ended session is taken out of the Cookie header before the page or route reads it.
  let staffCookie: string | null = null;
  const name = cookieName(SLUG), secret = process.env.SESSION_SECRET;
  if (secret && asksStaff(pathname) && req.cookies.has(name)) {
    const session = await open(req.cookies.get(name)?.value, secret).catch(() => null);
    const now = session ? await staffCookieNow(session, hubCheck) : 'keep';
    if (now !== 'keep') {
      const value = now === 'end' ? null : await seal(now, secret);
      headers.set('cookie', withCookie(req.headers.get('cookie'), name, value));
      staffCookie = now === 'end' || value === null ? clearCookieHeader(SLUG) : setCookieHeader(SLUG, value, Math.max(1, now.exp - Math.floor(Date.now() / 1000)));
    }
  }
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy', csp);
  res.headers.set(SCHEMA_HEADER, SCHEMA_MARKER);
  if (staffCookie) res.headers.append('set-cookie', staffCookie);
  return res;
}

export const config = { matcher: ['/((?!_next/static|live-map/|favicon.ico|icon|apple-icon.png).*)'] };
