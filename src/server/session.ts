import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, open, type StaffSession } from '@almash/kit/sso';
import { clearSharedReads } from '@almash/kit/db';
import { rpc } from '@/lib/db/repo';
import { LOOK_COOKIE, readLook } from '@/lib/look';
import { homeOf, mayOpen } from '@/features/portal/nav';
import { env, SLUG } from './env';
import type { Role } from './staff-standing';

// Staff sign in only through the Almash hub (routes /sso/*). The session is a signed cookie; the database is asked on
// every request whether the person is still active and the session not revoked (app.session_ok). The 5 minute hub
// check and its grace period run in src/proxy.ts, which can rewrite the cookie.
export const HUB_ROLES = ['admin', 'sales', 'service', 'field', 'finance', 'crew'] as const;
export { ROLE_MAP, type Role } from './staff-standing';
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', sales: 'Sales', guest_support: 'Guest support', operations: 'Operations', finance: 'Finance', crew: 'Crew' };
export interface Staff { id: string; role: Role; aal: 'aal1' | 'aal2'; sid: string; session: StaffSession;
  /** set while an Admin looks at the portal as another role: `role` is that role then */ look?: Look }
/** An open look (0290): an account, a partner's page or a role, read only, until it ends. */
export interface Look { token: string; staff_id: string; role: Role | null; partner_id: string | null; customer_id: string | null; what: string; until: string }

/** Who is signed in, whatever they look at. */
export const realStaff = cache(async (): Promise<Staff | null> => {
  const secret = env('SESSION_SECRET');
  if (!secret) return null;
  const s = await open((await cookies()).get(cookieName(SLUG))?.value, secret).catch(() => null);
  if (!s) return null;
  const ok = await rpc<boolean>('session_ok', { p_sid: s.sid, p_staff: s.staff_id }).catch(() => false);
  if (!ok) return null;
  return { id: s.staff_id, role: s.role as Role, aal: s.aal === 'aal2' ? 'aal2' : 'aal1', sid: s.sid, session: s };
});
/** The look this browser has open, if it is the signed-in Admin's own and not over. */
export const currentLook = cache(async (): Promise<Look | null> => {
  const c = readLook((await cookies()).get(LOOK_COOKIE)?.value), me = c ? await realStaff() : null;
  if (!c || !me) return null;
  const w = await rpc<Omit<Look, 'token'> | null>('view_state', { p_token: c.token }).catch(() => null);
  return w && w.staff_id === me.id ? { ...w, token: c.token } : null;
});
export const currentStaff = cache(async (): Promise<Staff | null> => {
  const [me, look] = await Promise.all([realStaff(), currentLook()]);
  return me && look?.role ? { ...me, role: look.role, look } : me;
});

export async function requireStaff(next = '/staff'): Promise<Staff> {
  const s = await currentStaff();
  if (!s) redirect(`/sso/start?next=${encodeURIComponent(next)}`);
  // one answer for a page of another role, on every page: who it is for, inside the portal (never the crash screen)
  const page = next.split('?')[0]!;
  if (!mayOpen(s.role, page)) redirect(page === '/staff' ? homeOf(s.role) : `/staff/no-access?page=${encodeURIComponent(page)}`);
  return s;
}
export const requireAdmin = (next = '/admin'): Promise<Staff> => requireStaff(next.startsWith('/admin') ? next : '/admin');

type Call = 'admin_read' | 'admin_do' | 'staff_read' | 'staff_do';
/** The one door for staff: the database checks the role and the second step, and dispatches an allow-listed name. */
export async function door<T = Record<string, unknown>>(staff: Staff, call: Call, name: string, p: Record<string, unknown> = {}): Promise<T> {
  if (staff.look) return rpc<T>('door_view', { p_view: staff.look.token, p_staff: staff.id, p_aal: staff.aal, p_call: call, p_name: name, p });   // it refuses every change
  return asSelf<T>(staff, call, name, p);
}
/** The door for the signed-in person, whatever they look at: only to start and close a look. */
export async function asSelf<T = Record<string, unknown>>(staff: Staff, call: Call, name: string, p: Record<string, unknown> = {}): Promise<T> {
  const r = await rpc<T>('door', { p_staff: staff.id, p_aal: staff.aal, p_call: call, p_name: name, p });
  if (call.endsWith('_do')) clearSharedReads();   // what a save changed is read again by the next visitor
  return r;
}
