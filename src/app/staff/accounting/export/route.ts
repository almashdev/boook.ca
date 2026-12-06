import { ledgerPdf } from '@almash/kit/ledger/pdf';
import { DbRefusal } from '@/lib/db/repo';
import { VIEWS, isDay, isView, ledgerCsv, ledgerTables } from '@/features/staff/ledger';
import { currentStaff, door } from '@/server/session';

// A ledger view for the accountant, as CSV or PDF: the same read and tables as the Accounting page. The database checks
// the role (Finance or Admin); nothing is cached.
export const dynamic = 'force-dynamic';
export async function GET(req: Request): Promise<Response> {
  const s = await currentStaff();
  if (!s) return new Response('Sign in to continue.', { status: 401 });
  const u = new URL(req.url).searchParams;
  const view = u.get('view') ?? '';
  if (!isView(view)) return new Response('Choose a view.', { status: 404 });
  const p = { view, ...(isDay(u.get('from') ?? '') ? { from: u.get('from') } : {}), ...(isDay(u.get('to') ?? '') ? { to: u.get('to') } : {}), ...(/^\d{4}$/.test(u.get('account') ?? '') ? { account: u.get('account') } : {}) };
  try {
    const d = await door<Record<string, unknown>>(s, 'staff_read', 'accounting', p);
    const name = `boook-${VIEWS[view].toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${String(d.from)}-to-${String(d.to)}`;
    const head = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
    if (u.get('format') === 'pdf') {
      const body = await ledgerPdf(`BOOOK: ${VIEWS[view]}`, `${view === 'tb' || view === 'bs' ? `As of ${String(d.to)}` : `${String(d.from)} to ${String(d.to)}`}, in ${String(d.currency)}`, ledgerTables(d));
      return new Response(Buffer.from(body), { headers: { ...head, 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${name}.pdf"` } });
    }
    return new Response(ledgerCsv(ledgerTables(d, true)), { headers: { ...head, 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}.csv"` } });
  } catch (e) { if (e instanceof DbRefusal) return new Response(e.message, { status: 422 }); throw e; }
}
