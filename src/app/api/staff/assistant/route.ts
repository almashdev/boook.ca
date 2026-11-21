import { DbRefusal } from '@/lib/db/repo';
import { ask, helpful } from '@/server/assistant';
import { currentStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
const json = (v: unknown, status = 200) => Response.json(v, { status, headers: { 'cache-control': 'no-store' } });
// The floating staff assistant. Staff with the second step only; the question is capped, logged and answered from the guides.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  if (!staff || staff.aal !== 'aal2') return json({ error: 'Sign in again to use the assistant.' }, 401);
  const b = (await req.json().catch(() => null)) as { question?: unknown; route?: unknown; id?: unknown; helpful?: unknown } | null;
  if (typeof b?.id === 'number' && typeof b.helpful === 'boolean') { await helpful(staff.id, b.id, b.helpful).catch(() => null); return json({ ok: true }); }
  const q = typeof b?.question === 'string' ? b.question.trim().slice(0, 500) : '';
  const route = typeof b?.route === 'string' && /^\/[a-z0-9/[\]-]{0,119}$/.test(b.route) ? b.route : null;
  if (q.length < 2) return json({ error: 'Write your question in a few words.' }, 400);
  try { return json(await ask(staff.id, q, route)); }
  catch (e) { if (e instanceof DbRefusal) return json({ error: e.message }, 400); throw e; }
}
