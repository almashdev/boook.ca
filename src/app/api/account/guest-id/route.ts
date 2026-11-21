import { DbRefusal, rpc } from '@/lib/db/repo';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';
import { currentGuest } from '@/server/guest';

export const dynamic = 'force-dynamic';
// The guest's photo ID for a stay: the front, and the back when it has one. Stored privately; staff are alerted (the
// database raises it) and check it in the portal; the check-in details open once it is approved. Earlier files of a refused ID are deleted at once.
export async function POST(req: Request): Promise<Response> {
  const f = await req.formData().catch(() => null);
  const number = typeof f?.get('number') === 'string' ? String(f!.get('number')) : '';
  if (!/^BK-\d{4,9}$/.test(number)) return new Response('Not found', { status: 404 });
  const back = `/account/stays/${number}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${back}?${q}#guest-id`, 'cache-control': 'no-store' } });
  const g = await currentGuest();
  if (!g) return new Response(null, { status: 303, headers: { location: `/account/sign-in?next=${encodeURIComponent(back)}` } });
  const files = ['front', 'back'].map((k) => f!.get(k)).filter((p): p is File => p instanceof File && p.size > 0);
  if (!files.length) return go(`error=${encodeURIComponent('Add a photo of the front of your ID.')}`);
  const saved: Saved[] = [];
  try {
    for (const p of files) saved.push(await saveUpload(p, `guest-id/${number}`, true, g.id));
    const r = await rpc<{ old_keys: string[] }>('account_id_submit', { p_session: g.session, p_number: number, p_files: saved });
    await removeFiles(r.old_keys ?? []);
  } catch (e) {
    await removeFiles(saved.map((s) => s.key));
    if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  return go('ok=1');
}
