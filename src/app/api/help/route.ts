import { rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { currentStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
const PORTALS = { staff: ['staff', 'admin', 'crew'], guest: ['guest', 'owner'] } as const;
const ACTIONS = new Set(['shown', 'guide', 'back', 'snooze']);
const TRIGGERS = new Set(['idle', 'errors', 'loop']);
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function who(): Promise<{ staff_id?: string; customer_id?: string; portals: readonly string[] } | null> {
  const s = await currentStaff().catch(() => null);
  if (s) return { staff_id: s.id, portals: PORTALS.staff };
  const g = await currentGuest().catch(() => null);
  return g ? { customer_id: g.id, portals: PORTALS.guest } : null;
}

// "Stuck?" help for the signed-in person: the settings, one guide section for the side panel, and the log of what the
// prompt showed and what they chose. Nobody signed in gets nothing.
export async function GET(req: Request): Promise<Response> {
  const w = await who();
  if (!w) return json({ settings: { on: false } });
  const u = new URL(req.url), portal = u.searchParams.get('portal'), slug = u.searchParams.get('slug');
  if (portal && slug) {
    if (!w.portals.includes(portal) || !/^[a-z0-9-]{1,60}$/.test(slug)) return json({ section: null }, 404);
    return json({ section: await rpc('help_section', { p_portal: portal, p_slug: slug }) });
  }
  const set = await rpc<Record<string, unknown> | null>('setting', { p_key: 'stuck_help' }).catch(() => null);
  return json({ settings: set ?? { on: false } });
}

export async function POST(req: Request): Promise<Response> {
  const w = await who();
  if (!w) return new Response(null, { status: 204 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = String(b?.action ?? ''), portal = String(b?.portal ?? ''), route = String(b?.route ?? '');
  if (!ACTIONS.has(action) || !w.portals.includes(portal) || !/^\/[a-z0-9/[\]-]{0,119}$/.test(route)) return new Response(null, { status: 400 });
  const trigger = TRIGGERS.has(String(b?.trigger)) ? String(b?.trigger) : null;
  const tab = typeof b?.tab === 'string' && /^[a-z0-9_-]{1,40}$/.test(b.tab) ? b.tab : null;
  await rpc('help_stuck_log', { p: { staff_id: w.staff_id ?? null, customer_id: w.customer_id ?? null, portal, route, tab, trigger, action } }).catch(() => console.error('stuck help event not kept'));
  return new Response(null, { status: 204 });
}
