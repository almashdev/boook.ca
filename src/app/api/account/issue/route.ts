import { currentGuest } from '@/server/guest';
import { removeFiles, saveUpload, type Saved } from '@/server/files';
import { addIssue, filesOf, NOT_FOUND, queuedIssue, replies, STAY } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// A problem reported during a stay, with up to 6 photos. The database decides how urgent it is, tells Guest support
// (an alert and a To do), the guest (a notice) and, for a problem with the place, its owner. The words never wait for the photos
// (0190): the page sends each photo by itself, then the report, then the photos of the report (`issue` and `files`).
export async function POST(req: Request): Promise<Response> {
  const f = await req.formData().catch(() => null);
  const number = String(f?.get('number') ?? '');
  if (!f || !STAY.test(number)) return NOT_FOUND();
  const r = replies(req, `/account/stays/${number}`, '#issues');
  const g = await currentGuest();
  if (!g) return r.signIn('/account/sign-in');
  const saved: Saved[] = [];
  return r.run('reported=1', async () => {
    const queued = queuedIssue(g, number, f, r.key);
    if (queued) return queued;
    try {
      for (const p of filesOf(f, 'photos', 6, null)) saved.push(await saveUpload(p, `issues/${number}`, false, g.id));
      return await addIssue(g, number, f, saved);
    } catch (e) { await removeFiles(saved.map((s) => s.key)); throw e; }
  });
}
