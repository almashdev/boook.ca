import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { applyCheck, moneyAllowed, open, standing, type CheckReply, type StaffSession } from '@almash/kit/sso';
import { bearerToken } from '@/features/mobile/contract';
import { rpc } from '@/lib/db/repo';
import { env, SLUG } from '../../env';
import { ROLE_MAP, type Role, type Staff } from '../../session';
import { hubPost } from '../../sso';

// Staff sign-in for the app (docs/apps/staff-signin.md). The person signs in on the site exactly as always (hub SSO and
// the second step, src/app/sso/*); the signed-in browser then asks /staff/app-handoff for a one-time code bound to the
// app's PKCE challenge. The app trades code + verifier for a bearer session here. The bearer session is tied to the same
// hub session id as the cookie, is asked of the hub every 5 minutes like the cookie, and ends when the hub says so.
export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const CHALLENGE = /^[a-f0-9]{64}$/;
export const isChallenge = (v: unknown): v is string => typeof v === 'string' && CHALLENGE.test(v);

/** Called from the site's own signed-in cookie session (never from a bearer): mints the one-time code. */
export async function mintCode(staff: Staff, challenge: string): Promise<string> {
  const code = randomBytes(32).toString('hex');
  await rpc('staff_app_mint', { p: { code_hash: sha(code), challenge, staff_id: staff.id, sid: staff.sid, role: staff.role, aal: staff.aal, sfa: staff.session.sfa, mv: staff.session.mv } });
  return code;
}

/** Trades a code and the PKCE verifier for a bearer token. Null when anything does not match (one answer for every cause). */
export async function redeemCode(code: unknown, verifier: unknown, device: unknown): Promise<{ token: string; role: Role } | null> {
  if (typeof code !== 'string' || !/^[a-f0-9]{64}$/.test(code) || typeof verifier !== 'string' || verifier.length < 43 || verifier.length > 128) return null;
  const token = randomBytes(32).toString('hex');
  const r = await rpc<{ role: Role } | null>('staff_app_redeem', { p: { code_hash: sha(code), challenge: sha(verifier), token_hash: sha(token), device: typeof device === 'string' ? device : '' } });
  return r ? { token, role: r.role } : null;
}

export type AppStaff = Staff & { token_hash: string; name: string | null; grace: boolean; step_up_ok: boolean };
async function hubCheck(sid: string): Promise<CheckReply | null> {
  try { return (await hubPost('/internal/v1/sso/check', { sid, biz: SLUG })) as CheckReply; } catch { return null; }
}

/** The staff member behind the bearer token, after the same checks the site makes on a cookie. Null when the session is over. */
export async function staffFrom(req: Request): Promise<AppStaff | null> {
  const token = bearerToken(req.headers.get('authorization'));
  if (!token) return null;
  const th = sha(token);
  const row = await rpc<{ staff_id: string; sid: string; role: Role; aal: 'aal1' | 'aal2'; sfa: number; mv: number; checked_at: number; exp: number; name: string | null } | null>('staff_app_open', { p_token_hash: th }).catch(() => null);
  if (!row) return null;
  let s: StaffSession = { sid: row.sid, staff_id: row.staff_id, role: row.role, functions: [], aal: row.aal, sfa: row.sfa, mv: row.mv, checked_at: row.checked_at, exp: row.exp };
  let st = standing(s, false);
  if (st.state === 'check') {
    const reply = await hubCheck(s.sid);
    if (reply) {
      const next = applyCheck(s, reply);
      const role = next ? (next.role === s.role ? s.role : (ROLE_MAP[next.role] ?? null)) : null;
      if (!next || !role) { await rpc('staff_app_end', { p_token_hash: th }).catch(() => undefined); return null; }
      s = { ...next, role }; st = { state: 'ok' };
      await rpc('staff_app_touch', { p: { token_hash: th, sfa: s.sfa, role: s.role, mv: s.mv } }).catch(() => undefined);
    } else {
      st = standing(s, false, undefined, false);
      if (st.state === 'ended') { await rpc('staff_app_end', { p_token_hash: th }).catch(() => undefined); return null; }
    }
  }
  if (st.state === 'ended') { await rpc('staff_app_end', { p_token_hash: th }).catch(() => undefined); return null; }
  return { id: s.staff_id, role: s.role as Role, aal: s.aal === 'aal2' ? 'aal2' : 'aal1', sid: s.sid, session: s, token_hash: th, name: row.name, grace: st.state === 'grace', step_up_ok: moneyAllowed(s, st).allowed };
}
/** Break-glass only: the short sealed token (30 minutes at most) minted by POST /admin/break-glass while the hub is down. The database is asked whether the person is still active. */
export const BG_MINUTES = 30;
export async function breakGlassFrom(req: Request): Promise<AppStaff | null> {
  const secret = env('SESSION_SECRET');
  const m = /^Bearer ([A-Za-z0-9._~+/=-]{20,4096})$/.exec(req.headers.get('authorization') ?? '');
  if (!secret || !m) return null;
  const s = await open(m[1], secret).catch(() => null);
  if (!s || s.exp - Math.floor(Date.now() / 1000) > BG_MINUTES * 60) return null;
  if (!(await rpc<boolean>('session_ok', { p_sid: s.sid, p_staff: s.staff_id }).catch(() => false))) return null;
  // the hub is down, so the money rules of its grace period apply (staff.ts answers with those words)
  return { id: s.staff_id, role: s.role as Role, aal: s.aal === 'aal2' ? 'aal2' : 'aal1', sid: s.sid, session: s, token_hash: '', name: null, grace: true, step_up_ok: false };
}
export const endSession = (th: string) => rpc('staff_app_end', { p_token_hash: th });
