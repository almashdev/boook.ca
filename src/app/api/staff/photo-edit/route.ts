import { photoOp } from '@/lib/photo-edit';
import { DbRefusal } from '@/lib/db/repo';
import { UploadProblem } from '@/server/files';
import { editListingPhoto } from '@/server/photo-edit';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
// Operations and Admin edit a photo of any property.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  const f = await req.formData().catch(() => null);
  const id = String(f?.get('listing_id') ?? ''), photo = String(f?.get('photo_id') ?? ''), op = photoOp(f?.get('op'));
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f-]{36}$/.test(photo) || !op) return new Response('Not found', { status: 404 });
  const page = `/staff/owners/listing/${id}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${page}?${q}`, 'cache-control': 'no-store' } });
  if (!staff) return new Response(null, { status: 303, headers: { location: `/sso/start?next=${encodeURIComponent(page)}` } });
  const p = { listing_id: id, photo_id: photo };
  try {
    await editListingPhoto(id, op, () => door(staff, 'staff_read', 'photo_edit_source', p), (from, key) => door(staff, 'staff_do', 'photo_edit', { ...p, from, key }));
  } catch (e) {
    if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  return go('ok=1');
}
