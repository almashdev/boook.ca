import { DbRefusal } from '@/lib/db/repo';
import { kitHeaders, kitPdf, type Kit } from '@/features/charges/kit';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
// The team copy of a charge's dispute kit (with the payment facts a card dispute asks for).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; charge: string }> }): Promise<Response> {
  const { charge } = await params;
  if (!/^[0-9a-f-]{36}$/.test(charge)) return new Response('Not found', { status: 404 });
  const staff = await currentStaff();
  if (!staff) return new Response('Sign in first', { status: 401 });
  let k: Kit | null;
  try { k = await door<Kit | null>(staff, 'staff_read', 'charge_kit', { id: charge }); }
  catch (e) { if (e instanceof DbRefusal) return new Response('Not allowed', { status: 403 }); throw e; }
  if (!k) return new Response('Not found', { status: 404 });
  return new Response(await kitPdf(k) as BodyInit, { headers: kitHeaders(k.charge.number) });
}
