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
  if (!visitor || typeof b.k !== 'string' || !KINDS.has(b.k) || typeof b.path !== 'string') return done;
  const utm = Object.fromEntries(Object.entries((b.utm && typeof b.utm === 'object' ? b.utm : {}) as Record<string, unknown>).filter(([k, v]) => ['source', 'medium', 'campaign'].includes(k) && typeof v === 'string').map(([k, v]) => [k, String(v).slice(0, 80)]));
  let ref: string | null = null;
  try { ref = typeof b.ref === 'string' && b.ref ? new URL(b.ref).hostname.slice(0, 120) : null; } catch { ref = null; }
  await rpc('track', { p: { visitor, kind: b.k, path: b.path.split('?')[0], referrer: ref, utm } }).catch(() => undefined);
  return done;
}
