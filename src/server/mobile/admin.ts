import 'server-only';
import { open, seal, newSession } from '@almash/kit/sso';
import { addressKey } from '@almash/kit/security';
import { signFileUrl } from '@almash/kit/storage';
import { adminRead, validLink, adminSaveInvestor, adminSendLink, adminSaveDocument, adminArchive } from '@almash/kit/investor';
import { parseAdminChange, learnError } from '@almash/kit/learn';
import type { DeckUpdate } from '@almash/kit/learn';
import { rpc } from '@/lib/db/repo';
import { deck } from '@/content/deck';
import updates from '@/content/deck-updates.json';
import { learn } from '@/features/learn/server';
import { investorDeps } from '../investor';
import { cacheStats } from '../page-cache';
import { door, type Staff } from '../session';
import { env, origin, rateIp } from '../env';
import { staffFrom } from './staff/auth';
import { breakGlassSignIn, hubReachable } from '../break-glass';
import type { Handler } from './kit';
import { makeAdminHandlers, type AdminDeps } from './admin/core';
import { gscNativeStart } from './admin/gsc-server';

const BG_MINUTES = 30;
/**
 * The staff session behind a bearer token, checked exactly as the site's currentStaff checks its cookie: the signed
 * value is opened with SESSION_SECRET (so it carries its role, its second step and its expiry) and the database is asked
 * whether the person is still active and the session not revoked. Tokens are minted only by the staff sign-in
 * (hub, 2FA) or the break-glass route below; this file never mints one for a role it did not verify.
 * Swap point: when the staff slice's native session lands, only this function changes.
 */
export async function requireMobileAdmin(req: Request): Promise<Staff | null> {
  // The normal app sign-in: the staff slice's bearer session, with the hub re-check, grace and step-up rules.
  const app = await staffFrom(req).catch(() => null);
  if (app) return app;
  // Break-glass only: a short sealed token (30 minutes at most) that this file's own sign-in route minted.
  const secret = env('SESSION_SECRET');
  const m = /^Bearer ([A-Za-z0-9._~+/=-]{20,4096})$/.exec(req.headers.get('authorization') ?? '');
  if (!secret || !m) return null;
  const sess = await open(m[1], secret).catch(() => null);
  if (!sess || sess.exp - Math.floor(Date.now() / 1000) > BG_MINUTES * 60) return null;
  const live = await rpc<boolean>('session_ok', { p_sid: sess.sid, p_staff: sess.staff_id }).catch(() => false);
  if (!live) return null;
  return { id: sess.staff_id, role: sess.role as Staff['role'], aal: sess.aal === 'aal2' ? 'aal2' : 'aal1', sid: sess.sid, session: sess };
}

const deps: AdminDeps = {
  staff: requireMobileAdmin,
  door: (st, call, name, p) => door(st as Staff, call, name, p),
  rpc: <T>(fn: string, args?: Record<string, unknown>) => (rpc as (f: string, a?: Record<string, unknown>) => Promise<unknown>)(fn, args) as Promise<T>,
  cacheStats: () => ({ ...cacheStats }),
  deck: () => ({ deck, updates: updates as DeckUpdate[] }),
  learnRead: (staff) => learn.admin(staff),
  learnSave: async (staff, f) => {
    const change = parseAdminChange(f);
    if (!change) return { ok: false, error: 'That change was not understood.' };
    try { await learn.save(staff, change); return { ok: true }; } catch (e) { return { ok: false, error: learnError(e) }; }
  },
  investorRead: (staff) => adminRead(investorDeps(), staff),
  investorDo: (op, staff, f) => ({ saveInvestor: adminSaveInvestor, sendLink: adminSendLink, saveDocument: adminSaveDocument, archive: adminArchive })[op](investorDeps(), staff, f),
  // The state names this app session (its token hash, or the break-glass session id) so the callback can find it without a cookie.
  gscStart: (st) => { const s = st as Staff & { token_hash?: string }; return gscNativeStart({ staff: s.id, sid: s.sid, th: s.token_hash ?? '' }); },
  // As the site's /admin/investors/version/[id]: the database asks for an Admin, a PDF gets a 5-minute signed link.
  investorVersion: async (staff, version) => {
    const v = await investorDeps().call<{ version_id: string; file_kind: string; link_url: string | null } | null>('admin_version', { staff, version }).catch(() => null);
    if (!v) return null;
    if (v.file_kind === 'link') return v.link_url && validLink(v.link_url) ? { kind: 'link', url: v.link_url } : null;
    return { kind: 'pdf', url: `${origin()}${await signFileUrl(investorDeps().fileSecret, 'GET', v.version_id, { ttlSeconds: 300, base: '/investor/file' })}` };
  },
  hubUp: hubReachable,
  // The same checks as src/app/break-glass/sign-in/route.ts: ten tries an hour per address, the hub must be down, the
  // account's own lock, password and six-digit code; a 30 minute second-step session.
  breakGlass: async (req, password, code) => {
    const secret = env('SESSION_SECRET');
    if (!secret) return { ok: false, error: 'Sign-in is not set up yet.', status: 503 };
    const key = await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local');
    if (!(await rpc<boolean>('rate_check', { p_key: `breakglass:${key ?? 'none'}`, p_max: 10, p_window: '1 hour' }).catch(() => false))) return { ok: false, error: 'Too many tries. Wait an hour.', status: 429 };
    const r = await breakGlassSignIn(password, code);
    if (!r.ok) return { ok: false, error: r.message, status: 403 };
    const now = Math.floor(Date.now() / 1000);
    const session = { ...newSession({ sid: r.sid, sub: r.staffId, role: 'admin', functions: [], aal: 'aal2', sfa: now, mv: 0 }, now), exp: now + BG_MINUTES * 60 };
    return { ok: true, token: await seal(session, secret), minutes: BG_MINUTES };
  }
};

// Native API handlers for the admin slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/admin.ts.
export const HANDLERS: Record<string, Handler> = Object.fromEntries(
  Object.entries(makeAdminHandlers(deps)).map(([k, h]) => [k, (c) => h({ req: c.req, url: c.url, id: c.id })])
);
