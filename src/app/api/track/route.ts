import { isBot } from '@almash/kit/track';
import { rpc } from '@/lib/db/repo';
import { visitorKey } from '@/server/visitor';

// The first-party beacon: a page view or a form step, keyed by the daily visitor hash. No cookies, no third parties.
const KINDS = new Set(['page_view', 'form_started', 'form_sent', 'cta_click', 'contact_click', 'search', 'game_opened']);
export async function POST(req: Request): Promise<Response> {
  const done = new Response(null, { status: 204 });
  if (isBot(req.headers.get('user-agent'))) return done;
  const raw = await req.text();
  if (raw.length > 4000) return done;
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw) as Record<string, unknown>; } catch { return done; }
  const visitor = await visitorKey(req.headers);
  if (!visitor || typeof b.k !== 'string' || typeof b.path !== 'string') return done;
  // the cookie notice's answer and errors caught in the browser travel on the same beacon
  if (b.k === 'cookie_choice') { await rpc('cookie_choice', { p_visitor: visitor, p_choice: b.choice === 'all' ? 'all' : 'essential' }).catch(() => undefined); return done; }
  if (b.k === 'client_error') { await rpc('client_error_add', { p: { visitor, path: b.path.split('?')[0], message: typeof b.message === 'string' ? b.message : '' } }).catch(() => undefined); return done; }
  if (!KINDS.has(b.k)) return done;
  const utm = Object.fromEntries(Object.entries((b.utm && typeof b.utm === 'object' ? b.utm : {}) as Record<string, unknown>).filter(([k, v]) => ['source', 'medium', 'campaign'].includes(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 80)]));
  let ref: string | null = null;
  try { ref = typeof b.ref === 'string' && b.ref ? new URL(b.ref).hostname.slice(0, 120) : null; } catch { ref = null; }
  // the visitor's place as the proxy in front reports it (country, region, city): never the address
  const h = req.headers, place = (k: string) => { const v = h.get(k); return v && /^[\p{L}\p{N} .,'-]{1,60}$/u.test(v) ? v : undefined; };
  const detail = h.get('cf-ipcountry') ? { country: place('cf-ipcountry'), region: place('cf-region'), city: place('cf-ipcity') } : {};
  await rpc('track', { p: { visitor, kind: b.k, path: b.path.split('?')[0], referrer: ref, utm, detail } }).catch(() => undefined);
  return done;
}
