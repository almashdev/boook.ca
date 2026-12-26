import { clientErrorKind, withPart } from '@almash/kit/client-error';
import { maskPersonal } from '@almash/kit/db';
import { addressKey } from '@almash/kit/security';
import { geoFromHeaders } from '@almash/kit/live-map';
import { isBot, pageField } from '@almash/kit/track';
import { rpc } from '@/lib/db/repo';
import { fromPhoneApp } from '@/lib/app-report';
import { env, origin, rateIp } from '@/server/env';
import { visitorKey } from '@/server/visitor';

// The first-party beacon: a page view or a form step, keyed by the daily visitor hash. No cookies, no third parties.
const KINDS = new Set(['page_view', 'form_started', 'form_sent', 'cta_click', 'contact_click', 'search', 'game_opened']);
export async function POST(req: Request): Promise<Response> {
  const done = new Response(null, { status: 204 });
  const raw = await req.text();
  if (raw.length > 12_000) return done;   // a phone app's report carries up to 4,000 characters of stack
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw) as Record<string, unknown>; } catch { return done; }
  // the phone app calls with its system's own name, which reads as a program and not as a browser
  if (!fromPhoneApp(b) && (raw.length > 4000 || isBot(req.headers.get('user-agent')))) return done;
  const visitor = await visitorKey(req.headers);
  if (!visitor || typeof b.k !== 'string' || typeof b.path !== 'string') return done;
  // the cookie notice's answer and errors caught in the browser travel on the same beacon
  if (b.k === 'cookie_choice') { await rpc('cookie_choice', { p_visitor: visitor, p_choice: b.choice === 'all' ? 'all' : 'essential' }).catch(() => undefined); return done; }
  if (b.k === 'client_error') {
    const path = pageField(b.path) ?? '/', message = typeof b.message === 'string' ? b.message : '', stack = typeof b.stack === 'string' ? b.stack : null;
    await rpc('client_error_add', { p: { visitor, path, message } }).catch(() => undefined);
    // a real crash of the site's own code (kit clientErrorKind) adds to the open To do of its error (0057). The kit's cap
    // (300 an hour) is one for the whole site, server errors included, so each address may add 10 an hour here.
    if (!/^\/[^\s]{0,299}$/.test(path) || clientErrorKind({ message, stack, origin: origin() }) !== 'crash') return done;
    const key = await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local');
    if (!(await rpc<boolean>('rate_check', { p_key: `crash:${key ?? 'none'}`, p_max: 10, p_window: '1 hour' }).catch(() => false))) return done;
    await rpc('site_error_log', { p: { kind: 'crash', path, message: withPart(maskPersonal(message).slice(0, 300), stack, origin()) } }).catch(() => undefined);
    return done;
  }
  if (!KINDS.has(b.k)) return done;
  const utm = Object.fromEntries(Object.entries((b.utm && typeof b.utm === 'object' ? b.utm : {}) as Record<string, unknown>).filter(([k, v]) => ['source', 'medium', 'campaign'].includes(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 80)]));
  let ref: string | null = null;
  try { ref = typeof b.ref === 'string' && b.ref ? new URL(b.ref).hostname.slice(0, 120) : null; } catch { ref = null; }
  // the visitor's place as the proxy in front reports it (country, region, city): never the address
  const h = req.headers, place = (k: string) => { const v = h.get(k); return v && /^[\p{L}\p{N} .,'-]{1,60}$/u.test(v) ? v : undefined; };
  const detail = h.get('cf-ipcountry') ? { country: place('cf-ipcountry'), region: place('cf-region'), city: geoFromHeaders(h).city ?? undefined } : {};
  await rpc('track', { p: { visitor, kind: b.k, path: pageField(b.path), referrer: ref, utm, detail } }).catch(() => undefined);
  return done;
}
