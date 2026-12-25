import { rpc } from '@/lib/db/repo';
import { fileHeaders } from '@/features/documents/pdf';
import { agreementPdf, type PaperStay } from '@/features/documents/papers';
import { currentGuest } from '@/server/guest';

export const dynamic = 'force-dynamic';
// The guest's own signed stay agreement, as a PDF.
export async function GET(_req: Request, { params }: { params: Promise<{ number: string }> }): Promise<Response> {
  const { number } = await params, g = await currentGuest();
  if (!g) return new Response('Sign in first', { status: 401 });
  const me = { p_session: g.session, p_number: number };
  const s = /^BK-\d{4,9}$/.test(number) ? await rpc<PaperStay | null>('account_stay', me) : null;
  if (!s?.agreement) return new Response('Not found', { status: 404 });
  return new Response(await agreementPdf(s) as BodyInit, { headers: fileHeaders(`boook-agreement-${number}.pdf`) });
}
