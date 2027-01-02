// View as (0290): an Admin looks at a person's account, a partner's page or the portal as another role. The cookie says only what is
// looked at ("person" or "role") and holds a random token; the database knows whose look it is, when it ends, and refuses every change.
// This file is pure: the proxy, the pages and the unit tests read it.
export const LOOK_COOKIE = '__Host-boook_view';
export const LOOK_ONLY = 'You are only looking. Nothing was changed.';
export type LookKind = 'person' | 'role';
export const lookCookie = (kind: LookKind, token: string, maxAge: number) => `${LOOK_COOKIE}=${kind}.${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
export const lookOver = `${LOOK_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
export function readLook(cookie: string | undefined): { kind: LookKind; token: string } | null {
  const m = /^(person|role)\.([a-f0-9]{64})$/.exec(cookie ?? '');
  return m ? { kind: m[1] as LookKind, token: m[2]! } : null;
}
// what always works: to close the look or start another, to sign out, the calls of other systems, the app's own session, the page counter
const ALWAYS = /^\/(staff\/view-as|sso\/[a-z]+|internal\/.*|api\/(m|track|visit|tick)(\/.*)?)$/;
// the Admin's own portal stays open for work in another tab while a person's account is looked at; a look as a role takes its place
const PORTAL = /^\/(staff|admin|api\/(staff|live|list-sort|bug-report))(\/|$)/;
/** Whether the proxy turns this request away before any page or action runs. */
export function lookRefuses(method: string, pathname: string, cookie: string | undefined): boolean {
  if (/^(GET|HEAD|OPTIONS)$/i.test(method) || cookie === undefined) return false;
  if (ALWAYS.test(pathname)) return false;
  return !(readLook(cookie)?.kind === 'person' && PORTAL.test(pathname));
}
