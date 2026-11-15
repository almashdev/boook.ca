import { DbRefusal } from '@/lib/db/repo';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
type Flat = Record<string, unknown>;
const cell = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
// leaves of the figures as rows: section, item, value (cents as dollars)
function rows(o: Flat, path: string[] = []): string[][] {
  return Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? rows(v as Flat, [...path, k])
    : Array.isArray(v) ? [] : [[path.join(' ') || 'total', k.replace(/_cents$/, ''), typeof v === 'number' && k.endsWith('_cents') ? (v / 100).toFixed(2) : String(v)]]));
}

// The company statement as a spreadsheet: every figure, then every stay of the month. Finance and Admin only.
export async function GET(req: Request): Promise<Response> {
  const staff = await currentStaff();
  const month = new URL(req.url).searchParams.get('month') ?? '';
  if (!staff) return new Response(null, { status: 303, headers: { location: `/sso/start?next=${encodeURIComponent('/staff/company')}` } });
  if (!/^\d{4}-\d{2}-01$/.test(month)) return new Response('Not found', { status: 404 });
  try {
    const d = await door<{ figures: Flat & { stays: Array<Record<string, unknown>> } }>(staff, 'staff_read', 'company', { month });
    const { stays, ...figures } = d.figures;
    const lines = [['Section', 'Item', 'Value'], ...rows(figures), [], ['Stay', 'Place', 'Check-in', 'Check-out', 'Owner place', 'Credited to'],
      ...stays.map((s) => [s.number, s.listing, s.check_in, s.check_out, s.owned ? 'yes' : 'no', s.sales ?? ''])];
    return new Response(lines.map((l) => l.map(cell).join(',')).join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="boook-company-${month.slice(0, 7)}.csv"`, 'cache-control': 'no-store' } });
  } catch (e) {
    if (e instanceof DbRefusal) return new Response(e.message, { status: 403 });
    throw e;
  }
}
