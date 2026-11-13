import { DbRefusal } from '@/lib/db/repo';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';
import { door, currentStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
// Turnover photos from the crew's phone (the camera opens from the field in the app). Each photo is checked by its
// bytes and stored under a key made here; the database then records it on the job, or refuses and the file goes.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  const f = await req.formData().catch(() => null);
  const id = typeof f?.get('id') === 'string' ? String(f!.get('id')) : '';
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const back = `/staff/turnovers/${id}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${back}?${q}`, 'cache-control': 'no-store' } });
  if (!staff) return new Response(null, { status: 303, headers: { location: `/sso/start?next=${encodeURIComponent(back)}` } });
  const photos = (f!.getAll('photos') as unknown[]).filter((p): p is File => p instanceof File && p.size > 0).slice(0, 12);
  if (!photos.length) return go(`error=${encodeURIComponent('Choose or take at least one photo.')}`);
  const kind = f!.get('kind') === 'damage_photo' ? 'damage_photo' : 'checkout_photo';
  for (const p of photos) {
    let saved: Saved | null = null;
    try {
      saved = await saveUpload(p, `turnovers/${id}`);
      await door(staff, 'staff_do', 'turnover_file', { turnover_id: id, kind, ...saved });
    } catch (e) {
      if (saved) await removeFiles([saved.key]);
      if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
      throw e;
    }
  }
  return go('ok=1');
}
