import { rpc } from '@/lib/db/repo';
import { kitHeaders, kitPdf, type Kit } from '@/features/charges/kit';
import { currentGuest } from '@/server/guest';

export const dynamic = 'force-dynamic';
// The guest's copy of a charge's dispute kit: the same evidence the team decides on.
export async function GET(_req: Request, { params }: { params: Promise<{ number: string; charge: string }> }): Promise<Response> {
  const { charge } = await params;
  if (!/^BKC-\d{4,9}$/.test(charge)) return new Response('Not found', { status: 404 });
  const g = await currentGuest();
  if (!g) return new Response('Sign in first', { status: 401 });
  const k = await rpc<Kit | null>('account_charge_kit', { p_session: g.session, p_charge: charge });
  if (!k) return new Response('Not found', { status: 404 });
  return new Response(await kitPdf(k) as BodyInit, { headers: kitHeaders(k.charge.number) });
}
