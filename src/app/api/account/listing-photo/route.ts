import { DbRefusal } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { UploadProblem } from '@/server/files';
import { addPhotos } from '@/server/supply';

export const dynamic = 'force-dynamic';
// Photos of a person's own listing (REQ-119), several at once. Each is checked by its bytes and stored under a key made here; the
// database records it on their listing, or refuses and the file goes.
export async function POST(req: Request): Promise<Response> {
  const g = await currentGuest();
  const f = await req.formData().catch(() => null);
  const id = String(f?.get('item_id') ?? '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const page = `/account/listings/${id}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${page}?${q}#photos`, 'cache-control': 'no-store' } });
  if (!g) return new Response(null, { status: 303, headers: { location: `/account/sign-in?next=${encodeURIComponent(page)}` } });
  const photos = f!.getAll('photos').filter((p): p is File => p instanceof File && p.size > 0).slice(0, 20);
  if (!photos.length) return go(`error=${encodeURIComponent('Choose at least one photo.')}`);
  try { await addPhotos(g, id, photos); }
  catch (e) { if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`); throw e; }
  return go('ok=1');
}
