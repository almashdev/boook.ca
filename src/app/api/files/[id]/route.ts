import { DbRefusal } from '@/lib/db/repo';
import { fileStore } from '@/server/files';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
// A stored file for staff, after the database allows it (guest ID only to the roles that check it; turnover photos to
// the crew on that job and to staff). Never cached, never framed, never run.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const staff = await currentStaff();
  if (!staff) return new Response('Sign in first', { status: 401 });
  let f: { key: string; content_type: string } | null;
  try { f = await door<{ key: string; content_type: string } | null>(staff, 'staff_read', 'file', { id }); }
  catch (e) { if (e instanceof DbRefusal) return new Response('Not allowed', { status: 403 }); throw e; }
  const obj = f ? await fileStore()?.get(f.key) : null;
  if (!f || !obj) return new Response('Not found', { status: 404 });
  return new Response(obj.body as BodyInit, { headers: { 'content-type': f.content_type, 'cache-control': 'private, no-store', 'content-disposition': 'inline',
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
}
