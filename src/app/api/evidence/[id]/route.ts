import { DbRefusal, rpc } from '@/lib/db/repo';
import { fileStore } from '@/server/files';
import { currentGuest } from '@/server/guest';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
// One evidence file of a charge: for staff, and for the guest of that stay (the photos of the place and their own
// uploads). Never cached, never framed, never run.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  let f: { key: string; content_type: string } | null = null;
  const staff = await currentStaff();
  if (staff) {
    try { f = await door<{ key: string; content_type: string } | null>(staff, 'staff_read', 'evidence_file', { id }); }
    catch (e) { if (!(e instanceof DbRefusal)) throw e; }
  }
  if (!f) { const g = await currentGuest(); if (g) f = await rpc<{ key: string; content_type: string } | null>('account_evidence_file', { p_session: g.session, p_evidence: id }); }
  const obj = f ? await fileStore()?.get(f.key) : null;
  if (!f || !obj) return new Response('Not found', { status: 404 });
  return new Response(obj.body as BodyInit, { headers: { 'content-type': f.content_type, 'cache-control': 'private, no-store', 'content-disposition': f.content_type === 'application/pdf' ? 'attachment' : 'inline',
    'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
}
