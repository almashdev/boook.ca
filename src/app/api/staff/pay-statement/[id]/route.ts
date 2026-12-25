import { ledgerPdf } from '@almash/kit/ledger/pdf';
import { statementTables, type Stub } from '@/features/staff/pay-statement';
import { dayRange } from '@/lib/dates';
import { DbRefusal } from '@/lib/db/repo';
import { currentStaff, door } from '@/server/session';

// One of your own pay statements as a PDF. The read gives only the signed-in person's approved statements, so another
// person's id is simply not found. Nothing is cached.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const s = await currentStaff();
  const { id } = await params;
  if (!s) return new Response(null, { status: 303, headers: { location: `/sso/start?next=${encodeURIComponent('/staff/pay')}`, 'cache-control': 'no-store' } });
  try {
    const d = await door<{ name: string; stubs: Stub[] }>(s, 'staff_read', 'my_pay', {});
    const stub = d.stubs.find((x) => x.id === id);
    if (!stub) return new Response('That pay statement was not found.', { status: 404 });
    const body = await ledgerPdf('BOOOK: Pay statement', `${d.name}, ${dayRange(stub.start, stub.end)}, in ${stub.currency}`, statementTables(stub));
    return new Response(Buffer.from(body), { headers: { 'content-type': 'application/pdf', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'content-disposition': `attachment; filename="boook-pay-${stub.start}-to-${stub.end}.pdf"` } });
  } catch (e) { if (e instanceof DbRefusal) return new Response(e.message, { status: 422 }); throw e; }
}
