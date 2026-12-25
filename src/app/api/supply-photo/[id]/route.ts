import { rpc } from '@/lib/db/repo';
import { fileStore } from '@/server/files';
import { currentGuest } from '@/server/guest';
import { currentStaff } from '@/server/session';

export const dynamic = 'force-dynamic';
// A photo of a posted listing (REQ-119). Once the listing is live anyone may load it (cached a day); before that only its owner and signed-in
// staff (never cached). Never framed, never run.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  let f = await rpc<{ key: string; content_type: string; public: boolean } | null>('supply_photo_get', { p_id: id });
  if (!f) {
    const [g, staff] = await Promise.all([currentGuest(), currentStaff()]);
    if (g || staff) f = await rpc<{ key: string; content_type: string; public: boolean } | null>('supply_photo_get', { p_id: id, p_session: g?.session ?? null, p_staff: staff?.id ?? null });
  }
  const obj = f ? await fileStore()?.get(f.key) : null;
  if (!f || !obj) return new Response('Not found', { status: 404 });
  return new Response(obj.body as BodyInit, { headers: { 'content-type': f.content_type, 'cache-control': f.public ? 'public, max-age=86400' : 'private, no-store',
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
}
