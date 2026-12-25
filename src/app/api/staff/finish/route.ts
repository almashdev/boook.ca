import { currentStaff, door } from '@/server/session';
import { finishOf } from '@/server/finish';
import { NOT_FOUND, once, replies } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// A check-in visit or a turnover finished while its photos were still on their way (0190): the queue sends the form once every
// photo is in. The same database call as the button on the page, which refuses it without its photos.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  const f = await req.formData().catch(() => null), done = f && finishOf(f);
  if (!done) return NOT_FOUND();
  const r = replies(req, done.back);
  if (!staff) return r.signIn('/sso/start');
  return r.run('ok=1', () => once(staff.id, 'finish', r.key, async () => { await door(staff, 'staff_do', done.name, done.p); return { ok: true }; }));
}
