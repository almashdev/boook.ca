import { DbRefusal, rpc } from '@/lib/db/repo';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';
import { currentGuest } from '@/server/guest';

export const dynamic = 'force-dynamic';
// A problem reported during a stay, with up to 6 photos. The database decides how urgent it is, tells Guest support
// (an alert and a To do), the guest (a notice) and, for a problem with the place, its owner.
const KINDS = new Set(['access', 'cleanliness', 'appliance', 'plumbing', 'heating_cooling', 'wifi', 'noise', 'safety', 'damage', 'other']);
export async function POST(req: Request): Promise<Response> {
  const f = await req.formData().catch(() => null);
  const number = typeof f?.get('number') === 'string' ? String(f!.get('number')) : '';
  if (!/^BK-\d{4,9}$/.test(number)) return new Response('Not found', { status: 404 });
  const back = `/account/stays/${number}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${back}?${q}#issues`, 'cache-control': 'no-store' } });
  const g = await currentGuest();
  if (!g) return new Response(null, { status: 303, headers: { location: `/account/sign-in?next=${encodeURIComponent(back)}` } });
  const category = String(f!.get('category') ?? '');
  const files = f!.getAll('photos').filter((p): p is File => p instanceof File && p.size > 0).slice(0, 6);
  const saved: Saved[] = [];
  try {
    for (const p of files) saved.push(await saveUpload(p, `issues/${number}`, false, g.id));
    await rpc('account_issue_add', { p_session: g.session, p_number: number, p: { category: KINDS.has(category) ? category : '', body: String(f!.get('body') ?? ''), urgent: f!.get('urgent') === 'on', on_arrival: f!.get('on_arrival') === 'on', files: saved } });
  } catch (e) {
    await removeFiles(saved.map((s) => s.key));
    if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  return go('reported=1');
}
