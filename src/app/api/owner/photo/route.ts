import { DbRefusal, rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';

export const dynamic = 'force-dynamic';
// An owner's property photos (several at once; from the phone camera in the app). Each is checked by its bytes and
// stored under a key made here; the database records it on the property, or refuses and the file goes.
export async function POST(req: Request): Promise<Response> {
  const g = await currentGuest();
  const f = await req.formData().catch(() => null);
  const id = typeof f?.get('listing_id') === 'string' ? String(f!.get('listing_id')) : '';
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const page = `/owner/properties/${id}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${page}?${q}#photos`, 'cache-control': 'no-store' } });
  if (!g) return new Response(null, { status: 303, headers: { location: `/account/sign-in?next=${encodeURIComponent(page)}` } });
  const photos = (f!.getAll('photos') as unknown[]).filter((p): p is File => p instanceof File && p.size > 0).slice(0, 20);
  if (!photos.length) return go(`error=${encodeURIComponent('Choose at least one photo.')}`);
  for (const p of photos) {
    let saved: Saved | null = null;
    try {
      saved = await saveUpload(p, `listings/${id}`, false, g.id);
      await rpc('owner_photo_add', { p_session: g.session, p: { listing_id: id, ...saved } });
    } catch (e) {
      if (saved) await removeFiles([saved.key]);
      if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
      throw e;
    }
  }
  return go('ok=1');
}
