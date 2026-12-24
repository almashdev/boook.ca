import { rpc } from '@/lib/db/repo';
import { fileHeaders } from '@/features/documents/pdf';
import { receiptPdf, type PaperStay } from '@/features/documents/papers';
import { currentGuest } from '@/server/guest';

export const dynamic = 'force-dynamic';
// The guest's own receipt for a stay, as a PDF.
export async function GET(_req: Request, { params }: { params: Promise<{ number: string }> }): Promise<Response> {
  const { number } = await params, g = await currentGuest();
  if (!g) return new Response('Sign in first', { status: 401 });
  const me = { p_session: g.session, p_number: number };
  const s = /^BK-\d{4,9}$/.test(number) ? await rpc<PaperStay | null>('account_stay', me) : null;
  if (!s) return new Response('Not found', { status: 404 });
  const plan = await rpc<{ balance_cents: number } | null>('account_stay_plan', me);
  return new Response(await receiptPdf(s, g, plan?.balance_cents ?? 0) as BodyInit, { headers: fileHeaders(`boook-receipt-${number}.pdf`) });
}
