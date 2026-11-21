import { DbRefusal, rpc } from '@/lib/db/repo';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';
import { currentGuest } from '@/server/guest';

export const dynamic = 'force-dynamic';
// Photos the guest takes on arrival (up to 6 at a time, 30 a stay): how they found the place, kept as evidence.
export async function POST(req: Request): Promise<Response> {
  const f = await req.formData().catch(() => null);
  const number = String(f?.get('number') ?? '');
  if (!/^BK-\d{4,9}$/.test(number)) return new Response('Not found', { status: 404 });
  const back = `/account/stays/${number}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${back}?${q}#arrival`, 'cache-control': 'no-store' } });
  const g = await currentGuest();
  if (!g) return new Response(null, { status: 303, headers: { location: `/account/sign-in?next=${encodeURIComponent(back)}` } });
  const files = f!.getAll('photos').filter((p): p is File => p instanceof File && p.size > 0).slice(0, 6);
  if (!files.length) return go(`error=${encodeURIComponent('Choose at least one photo.')}`);
  const saved: Saved[] = [];
  try {
    for (const p of files) { const s = await saveUpload(p, `checkin/${number}`, false, g.id); saved.push(s); await rpc('account_checkin_photo', { p_session: g.session, p: { number, ...s } }); }
  } catch (e) {
    await removeFiles(saved.slice(-1).map((s) => s.key));
    if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  return go('photos=1');
}
