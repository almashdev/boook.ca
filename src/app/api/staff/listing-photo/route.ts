import { DbRefusal } from '@/lib/db/repo';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
// Staff add photos to any property (Operations and Admin): checked by their bytes, stored under a key made here.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  const f = await req.formData().catch(() => null);
  const id = typeof f?.get('listing_id') === 'string' ? String(f!.get('listing_id')) : '';
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const page = `/staff/owners/listing/${id}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${page}?${q}`, 'cache-control': 'no-store' } });
  if (!staff) return new Response(null, { status: 303, headers: { location: `/sso/start?next=${encodeURIComponent(page)}` } });
  const photos = (f!.getAll('photos') as unknown[]).filter((p): p is File => p instanceof File && p.size > 0).slice(0, 20);
  if (!photos.length) return go(`error=${encodeURIComponent('Choose at least one photo.')}`);
  for (const p of photos) {
    let saved: Saved | null = null;
    try {
      saved = await saveUpload(p, `listings/${id}`);
      await door(staff, 'staff_do', 'photo_add', { listing_id: id, ...saved });
    } catch (e) {
      if (saved) await removeFiles([saved.key]);
      if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
      throw e;
    }
  }
  return go('ok=1');
}
