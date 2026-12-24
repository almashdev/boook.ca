import { rpc } from '@/lib/db/repo';
import { fileHeaders } from '@/features/documents/pdf';
import { yearCsv, yearPdf, type OwnerYear } from '@/features/documents/papers';
import { currentOwner } from '@/server/owners';

export const dynamic = 'force-dynamic';
// The owner's year of sent statements for their taxes: /owner/year/2026 is the PDF, ?as=csv the spreadsheet.
export async function GET(req: Request, { params }: { params: Promise<{ year: string }> }): Promise<Response> {
  const { year } = await params, o = await currentOwner();
  if (!o) return new Response('Sign in first', { status: 401 });
  if (!/^20\d\d$/.test(year)) return new Response('Not found', { status: 404 });
  const y = await rpc<OwnerYear>('owner_year', { p_session: o.guest.session, p_year: Number(year) });
  return new URL(req.url).searchParams.get('as') === 'csv' ? new Response(yearCsv(y), { headers: fileHeaders(`boook-${year}.csv`, 'text/csv; charset=utf-8') }) : new Response(await yearPdf(y) as BodyInit, { headers: fileHeaders(`boook-${year}.pdf`) });
}
