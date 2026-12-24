import { photoOp } from '@/lib/photo-edit';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { UploadProblem } from '@/server/files';
import { currentGuest } from '@/server/guest';
import { editListingPhoto } from '@/server/photo-edit';

export const dynamic = 'force-dynamic';
// An owner edits one of their property's photos.
export async function POST(req: Request): Promise<Response> {
  const g = await currentGuest();
  const f = await req.formData().catch(() => null);
  const id = String(f?.get('listing_id') ?? ''), photo = String(f?.get('photo_id') ?? ''), op = photoOp(f?.get('op'));
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f-]{36}$/.test(photo) || !op) return new Response('Not found', { status: 404 });
  const page = `/owner/properties/${id}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${page}?${q}#photos`, 'cache-control': 'no-store' } });
  if (!g) return new Response(null, { status: 303, headers: { location: `/account/sign-in?next=${encodeURIComponent(page)}` } });
  const p = { listing_id: id, photo_id: photo };
  try {
    await editListingPhoto(id, op, () => rpc('owner_photo_edit_source', { p_session: g.session, p }), (from, key) => rpc('owner_photo_edit', { p_session: g.session, p: { ...p, from, key } }));
  } catch (e) {
    if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  return go('ok=1');
}
