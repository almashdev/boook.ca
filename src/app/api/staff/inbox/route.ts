import { staffInbox } from '@/server/inbox';
import { currentStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
const json = (v: unknown, status = 200) => Response.json(v, { status, headers: { 'cache-control': 'no-store' } });
// The inbox of the staff portal (0277): only a signed-in staff member; the database checks the role, the person and the lead.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  if (!staff) return json({ ok: false, error: 'Sign in again.' }, 401);
  const text = await req.text();
  const b: unknown = text.length > 90_000 ? null : (() => { try { return JSON.parse(text); } catch { return null; } })();
  if (!b || typeof b !== 'object' || Array.isArray(b)) return json({ ok: false, error: 'That did not work. Try again.' }, 400);
  return json(await staffInbox(staff, b as Record<string, unknown>));
}
