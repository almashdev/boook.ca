import sharp from 'sharp';
import { rpc } from '@/lib/db/repo';
import { fileStore } from '@/server/files';
import { currentGuest } from '@/server/guest';
import { currentStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
// each small copy is made once and kept while there is room: an edited photo has another key
const kept = new Map<string, Promise<Uint8Array | null>>();
function smallOf(key: string, body: Uint8Array): Promise<Uint8Array | null> {
  let p = kept.get(key);
  if (!p) {
    p = sharp(body, { limitInputPixels: 80_000_000 }).rotate().resize(256, 256).jpeg({ quality: 70 }).toBuffer().catch(() => null);
    if (kept.size >= 300) kept.delete(kept.keys().next().value!);
    kept.set(key, p);
  }
  return p;
}
// A property photo. Once the place is live anyone may load it (cached a day); before that only its owner and signed-in
// staff (never cached). ?small=1 is the live place's photo at the size of a phone widget. Never framed, never run.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  let f = await rpc<{ key: string; content_type: string; public: boolean } | null>('photo_get', { p_id: id });
  if (!f) {
    const [g, staff] = await Promise.all([currentGuest(), currentStaff()]);
    if (g || staff) f = await rpc<{ key: string; content_type: string; public: boolean } | null>('photo_get', { p_id: id, p_session: g?.session ?? null, p_staff: staff?.id ?? null });
  }
  const obj = f ? await fileStore()?.get(f.key) : null;
  if (!f || !obj) return new Response('Not found', { status: 404 });
  const small = f.public && new URL(req.url).searchParams.get('small') === '1';
  const body = small ? await smallOf(f.key, obj.body) : obj.body;
  if (!body) return new Response('Not found', { status: 404 });
  return new Response(body as BodyInit, { headers: { 'content-type': small ? 'image/jpeg' : f.content_type, 'cache-control': f.public ? 'public, max-age=86400' : 'private, no-store',
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
}
