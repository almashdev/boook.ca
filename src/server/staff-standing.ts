import { applyCheck, standing, type CheckReply, type StaffSession } from '@almash/kit/sso';

// What a staff cookie is worth right now (used by src/proxy.ts and the app's bearer sessions). No server-only import: unit tests read it.
/** The hub's role names and the names used here. */
export const ROLE_MAP: Record<string, Role> = { admin: 'admin', sales: 'sales', service: 'guest_support', field: 'operations', finance: 'finance', crew: 'crew' };
export type Role = 'admin' | 'sales' | 'guest_support' | 'operations' | 'finance' | 'crew';

/** The session after the hub's answer, with the role in this site's own name; null when the person is no longer active or has no role here. */
export function afterCheck(s: StaffSession, reply: CheckReply): StaffSession | null {
  const next = applyCheck(s, reply);
  if (!next || next.role === s.role) return next;
  const role = ROLE_MAP[next.role];
  return role ? { ...next, role } : null;
}

/** Paths that can show or change staff data. The page beacon never does, and the phone app's API carries its own bearer session. */
export const asksStaff = (pathname: string): boolean => /^\/(staff|admin|api|app)(\/|$)/.test(pathname) && !/^\/api\/(track|m)(\/|$)/.test(pathname);

/** 'keep': serve as it is. 'end': this very request is served without the staff cookie. A session: carry on with this one. */
export async function staffCookieNow(s: StaffSession, ask: (sid: string) => Promise<CheckReply | null>): Promise<'keep' | 'end' | StaffSession> {
  const now = standing(s, false);
  if (now.state === 'ended') return 'end';
  if (now.state !== 'check') return 'keep';
  const reply = await ask(s.sid);
  if (reply) return afterCheck(s, reply) ?? 'end';
  return standing(s, false, undefined, false).state === 'ended' ? 'end' : 'keep';
}

/** The Cookie header with one cookie taken out or given a new value. */
export function withCookie(header: string | null, name: string, value: string | null): string {
  const rest = (header ?? '').split(';').map((c) => c.trim()).filter((c) => c && c.split('=')[0]!.trim() !== name);
  return [...rest, ...(value === null ? [] : [`${name}=${value}`])].join('; ');
}
