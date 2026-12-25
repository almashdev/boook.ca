import 'server-only';
import { createBugReportRoute } from '@almash/kit/bug-report/route';
import { uploadKey, type Rpc } from '@almash/kit/uploads/server';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { origin } from './env';
import { fileStore } from './files';
import { door, type Staff } from './session';

// Report a bug (kit bug-report): the report, and its pictures one at a time ahead of it (kit uploads), kept in the private file
// store. The same for the site and the phone app; `who` reads the session of each. The database checks the person again.
const rate = (key: string, max: number, window: string) => rpc<boolean>('rate_check', { p_key: key, p_max: max, p_window: window }).catch(() => false);
export const bugReportRoute = (who: (req: Request) => Promise<Staff | null>) => async (req: Request): Promise<Response> => {
  const staff = await who(req);
  // 5 reports a minute a person, asked before the body is read. A picture comes with the key of its own: it has its own limit, `room`.
  const shot = !!uploadKey(req.headers);
  if (staff && !shot && !(await rate(`bug-report:${staff.id}`, 5, '1 minute'))) return Response.json({ ok: false, message: 'Too many reports at once. Wait a minute.' }, { status: 429, headers: { 'cache-control': 'private, no-store' } });
  return createBugReportRoute({
    staff: async () => staff, origin: origin(), portals: ['staff'], schema: SCHEMA_MARKER, rpc: rpc as Rpc,
    room: (w) => rate(`bug-shot:${w.id}`, 60, '1 hour'),
    put: async (path, bytes, mime) => { const s = fileStore(); if (!s) throw new Error('no file store'); await s.put(path, bytes, mime); },
    drop: async (path) => { await fileStore()?.delete(path); },
    create: async (w, report) => {
      if (shot) return { ok: false, message: 'Send the report again.' };
      try { return { ok: true, number: (await door<{ number: string }>(w, 'staff_do', 'bug_report_send', { ...report, portal: 'staff' })).number }; }
      catch (e) { if (e instanceof DbRefusal && !e.later) return { ok: false, message: e.message }; throw e; }
    }
  })(req);
};
