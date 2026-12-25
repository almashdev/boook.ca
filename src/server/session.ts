import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, open, type StaffSession } from '@almash/kit/sso';
import { clearSharedReads } from '@almash/kit/db';
import { rpc } from '@/lib/db/repo';
import { env, SLUG } from './env';

// Staff sign in only through the Almash hub (routes /sso/*). The session is a signed cookie; the database is asked on
// every request whether the person is still active and the session not revoked (app.session_ok). The 5 minute hub
// check and its grace period run in src/proxy.ts, which can rewrite the cookie.
export const HUB_ROLES = ['admin', 'sales', 'service', 'field', 'finance', 'crew'] as const;
export const ROLE_MAP: Record<string, Role> = { admin: 'admin', sales: 'sales', service: 'guest_support', field: 'operations', finance: 'finance', crew: 'crew' };
export type Role = 'admin' | 'sales' | 'guest_support' | 'operations' | 'finance' | 'crew';
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', sales: 'Sales', guest_support: 'Guest support', operations: 'Operations', finance: 'Finance', crew: 'Crew' };
/** A crew member reaches only these pages of the portal (the database refuses every other call for them too). */
export const CREW_PAGES = ['/staff/turnovers', '/staff/checkins', '/staff/alerts', '/staff/bug', '/staff/bug-reports', '/staff/guide', '/staff/academy', '/staff/pay', '/staff/agents'];
export interface Staff { id: string; role: Role; aal: 'aal1' | 'aal2'; sid: string; session: StaffSession }

export const currentStaff = cache(async (): Promise<Staff | null> => {
  const secret = env('SESSION_SECRET');
  if (!secret) return null;
  const s = await open((await cookies()).get(cookieName(SLUG))?.value, secret).catch(() => null);
  if (!s) return null;
  const ok = await rpc<boolean>('session_ok', { p_sid: s.sid, p_staff: s.staff_id }).catch(() => false);
  if (!ok) return null;
  return { id: s.staff_id, role: s.role as Role, aal: s.aal === 'aal2' ? 'aal2' : 'aal1', sid: s.sid, session: s };
});

export async function requireStaff(next = '/staff'): Promise<Staff> {
  const s = await currentStaff();
  if (!s) redirect(`/sso/start?next=${encodeURIComponent(next)}`);
  return s;
}
export async function requireAdmin(next = '/admin'): Promise<Staff> {
  const s = await requireStaff(next);
  if (s.role !== 'admin') redirect('/staff');
  return s;
}

type Call = 'admin_read' | 'admin_do' | 'staff_read' | 'staff_do';
/** The one door for staff: the database checks the role and the second step, and dispatches an allow-listed name. */
export async function door<T = Record<string, unknown>>(staff: Staff, call: Call, name: string, p: Record<string, unknown> = {}): Promise<T> {
  const r = await rpc<T>('door', { p_staff: staff.id, p_aal: staff.aal, p_call: call, p_name: name, p });
  if (call.endsWith('_do')) clearSharedReads();   // what a save changed is read again by the next visitor
  return r;
}
