import { bugShotKey, readBugReport } from '@almash/kit/bug-report';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { fileStore } from '@/server/files';
import { currentStaff, door } from '@/server/session';

// Report a bug (0081, kit bug-report): POST the form a BugReportButton sends (checked and cleaned again here), the pictures kept in
// the private file store under a key made here (bug-reports/<id>/). The cross-site guard runs in src/proxy.ts. GET ?id=<report>&n=<i>:
// one picture, for its reporter or an Admin (the database decides who may read the report). Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Shot = { path: string; mime: string; bytes: number; kind: string };
const said = (e: unknown, d: string) => (e instanceof DbRefusal ? e.message : d);

export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  if (!staff) return Response.json({ ok: false, message: 'Sign in again.' }, { status: 401, headers: H });
  // 5 sends a minute per person, checked before the body (and its pictures) is read
  if (!(await rpc<boolean>('rate_check', { p_key: `bug-report:${staff.id}`, p_max: 5, p_window: '1 minute' }).catch(() => false)))
    return Response.json({ ok: false, message: 'Too many reports at once. Wait a minute.' }, { status: 429, headers: H });
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? 'boook.ca';
  const r = await readBugReport(await req.formData().catch(() => null), { origin: `https://${host}`, portals: ['staff'], schema: SCHEMA_MARKER, userAgent: req.headers.get('user-agent') });
  if (!r.ok) return Response.json({ ok: false, message: r.message }, { status: r.status, headers: H });
  const store = fileStore();
  if (r.shots.length && !store) return Response.json({ ok: false, message: 'Pictures cannot be kept right now. Send the report without them.' }, { status: 503, headers: H });
  // The pictures are stored first (their keys go in the report); if the database refuses the report, they are deleted again.
  const shots: Shot[] = [];
  try {
    for (const s of r.shots) {
      const path = bugShotKey(r.report.id, s.ext);
      await store!.put(path, s.bytes, s.mime);
      shots.push({ path, mime: s.mime, bytes: s.bytes.length, kind: s.kind });
    }
    const out = await door<{ id: string; number: string }>(staff, 'staff_do', 'bug_report_send', { ...r.report, portal: 'staff', screenshots: shots });
    return Response.json({ ok: true, data: out }, { headers: H });
  } catch (e) {
    await Promise.all(shots.map((s) => store!.delete(s.path).catch(() => null)));
    return Response.json({ ok: false, message: said(e, 'The report was not sent.') }, { status: 400, headers: H });
  }
}

export async function GET(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const id = q.get('id') ?? '', n = Number(q.get('n') ?? 0);
  if (!UUID.test(id) || !Number.isInteger(n) || n < 0 || n > 5) return new Response('Unknown picture.', { status: 400, headers: H });
  const staff = await currentStaff();
  if (!staff) return new Response('Sign in again.', { status: 401, headers: H });
  const b = await door<{ screenshots?: Shot[] }>(staff, 'staff_read', 'bug_reports', { id }).catch(() => null);
  const shot = b?.screenshots?.[n];
  const got = shot && /^bug-reports\//.test(shot.path) ? await fileStore()?.get(shot.path) : null;
  if (!shot || !got) return new Response('No such picture.', { status: 404, headers: H });
  return new Response(Buffer.from(got.body), { headers: { 'content-type': ['image/png', 'image/jpeg', 'image/webp'].includes(shot.mime) ? shot.mime : 'application/octet-stream', ...H,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
}
