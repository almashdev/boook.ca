import { DbRefusal, rpc } from '@/lib/db/repo';
import { fileStore } from '@/server/files';
import { currentGuest } from '@/server/guest';
import { NOT_FOUND, UUID } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// An owner opens a file they sent, and only theirs. Never cached, never framed, never run.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!UUID.test(id)) return NOT_FOUND();
  const g = await currentGuest();
  if (!g) return new Response('Sign in first', { status: 401 });
  const f = await rpc<{ key: string; content_type: string } | null>('owner_file', { p_session: g.session, p_id: id }).catch((e) => { if (e instanceof DbRefusal) return null; throw e; });
  const obj = f ? await fileStore()?.get(f.key) : null;
  if (!f || !obj) return NOT_FOUND();
  return new Response(obj.body as BodyInit, { headers: { 'content-type': f.content_type, 'cache-control': 'private, no-store', 'content-disposition': 'inline',
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
}
