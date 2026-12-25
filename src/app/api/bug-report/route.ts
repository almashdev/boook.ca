import { bugReportRoute } from '@/server/bug-report';
import { fileStore } from '@/server/files';
import { currentStaff, door } from '@/server/session';

// Report a bug (0081, kit bug-report): POST a report or one picture ahead of it (src/server/bug-report.ts). The cross-site guard runs
// in src/proxy.ts. GET ?id=<report>&n=<i>: one picture, for its reporter or an Admin (the database decides who may read the report).
// Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Shot = { path: string; mime: string; bytes: number; kind: string };

export const POST = bugReportRoute(() => currentStaff());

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
