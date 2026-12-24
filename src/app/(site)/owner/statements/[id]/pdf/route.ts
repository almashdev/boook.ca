import { rpc } from '@/lib/db/repo';
import { fileHeaders } from '@/features/documents/pdf';
import { statementPdf } from '@/features/documents/papers';
import type { Statement } from '@/features/owner/StatementView';
import { currentOwner } from '@/server/owners';

export const dynamic = 'force-dynamic';
// One statement of the signed-in owner, as a PDF.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params, o = await currentOwner();
  if (!o) return new Response('Sign in first', { status: 401 });
  const s = /^[0-9a-f-]{36}$/.test(id) ? await rpc<Statement | null>('owner_statement', { p_session: o.guest.session, p_id: id }) : null;
  if (!s) return new Response('Not found', { status: 404 });
  return new Response(await statementPdf(s) as BodyInit, { headers: fileHeaders(`boook-statement-${s.period.slice(0, 7)}.pdf`) });
}
