import { rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';
import { filesOf, NOT_FOUND, queuedId, replies, STAY } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// The guest's photo ID for a stay: the front, and the back when it has one. Stored privately; staff are alerted (the
// database raises it) and check it in the portal; the check-in details open once it is approved. Earlier files of a refused ID are
// deleted at once. The page sends each side by itself, then the sides together (`files`, 0192); one no save used goes after a day.
export async function POST(req: Request): Promise<Response> {
  const f = await req.formData().catch(() => null);
  const number = String(f?.get('number') ?? '');
  if (!f || !STAY.test(number)) return NOT_FOUND();
  const r = replies(req, `/account/stays/${number}`, '#guest-id');
  const g = await currentGuest();
  if (!g) return r.signIn('/account/sign-in');
  const files = [...filesOf(f, 'front', 1, null), ...filesOf(f, 'back', 1, null)], saved: Saved[] = [];
  return r.run('ok=1', async () => {
    const queued = queuedId(g, number, f, r.key);
    if (queued) return queued;
    if (!files.length) throw new UploadProblem('Add a photo of the front of your ID.');
    try {
      for (const p of files) saved.push(await saveUpload(p, `guest-id/${number}`, true, g.id));
      await removeFiles((await rpc<{ old_keys: string[] | null }>('account_id_submit', { p_session: g.session, p_number: number, p_files: saved })).old_keys ?? []);
      return {};
    } catch (e) { await removeFiles(saved.map((s) => s.key)); throw e; }
  });
}
