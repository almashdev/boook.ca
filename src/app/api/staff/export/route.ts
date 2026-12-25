import { csvFile } from '@/lib/csv';
import { COLUMNS, isKind, type Records } from '@/lib/records';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
// The search of stays, payments or guests as a file (0148). A POST, so what was searched for never stands in an address; the database checks the role and
// writes who took which list to the audit log. 30 files an hour per person.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  if (!staff) return new Response(null, { status: 303, headers: { location: `/sso/start?next=${encodeURIComponent('/staff/records')}` } });
  const f = await req.formData().catch(() => null), v = (k: string) => { const x = f?.get(k); return typeof x === 'string' ? x.trim().slice(0, 80) : ''; };
  const kind = v('kind');
  if (!isKind(kind)) return new Response('Not found', { status: 404 });
  const no = (m: string, status: number) => new Response(m, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  if (!(await rpc<boolean>('rate_check', { p_key: `export:${staff.id}`, p_max: 30, p_window: '1 hour' }).catch(() => false))) return no('That is a lot of files in a short time. Please wait an hour.', 429);
  try {
    const d = await door<Records>(staff, 'staff_do', 'records_export', { kind, q: v('q'), status: v('status'), from: v('from'), to: v('to') });
    const cols = COLUMNS[kind], day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
    return new Response(csvFile([cols.map(([h]) => h), ...d.rows.map((r) => cols.map(([, get]) => get(r)))]), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="boook-${kind}-${day}.csv"`, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  } catch (e) { if (e instanceof DbRefusal) return no(e.message, 403); throw e; }
}
