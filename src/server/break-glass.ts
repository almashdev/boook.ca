import 'server-only';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { acceptedStep } from '@almash/kit/auth';
import { rpc } from '@/lib/db/repo';
import { env } from './env';

// Break-glass admin (hub contract rule 5): one local account that works only while the hub cannot be reached, with a
// password and a six-digit code. Every use is in the audit log and raises a site health alert. It is switched on with
// scripts/break-glass.mjs on the server; nothing about it lives in the repo.
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `scrypt$32768$${salt.toString('base64url')}$${scryptSync(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('base64url')}`;
}
function passwordOk(password: string, stored: string | null): boolean {
  const m = /^scrypt\$(\d+)\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/.exec(stored ?? '');
  // an unknown account still costs one hash, so timing says nothing
  const salt = m ? Buffer.from(m[2]!, 'base64url') : Buffer.alloc(16), want = m ? Buffer.from(m[3]!, 'base64url') : Buffer.alloc(32);
  const got = scryptSync(password, salt, 32, { N: m ? Number(m[1]) : 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return !!m && got.length === want.length && timingSafeEqual(got, want);
}

/** True when the hub answers. Break-glass is refused while it does: staff sign in at the hub. */
export async function hubReachable(): Promise<boolean> {
  const hub = env('HUB_INTERNAL_URL') ?? env('HUB_PUBLIC_URL');
  if (!hub) return false;
  try { return (await fetch(`${hub.replace(/\/$/, '')}/.well-known/jwks.json`, { signal: AbortSignal.timeout(2500) })).ok; } catch { return false; }
}

interface LocalAdmin { enabled: boolean; password_hash: string | null; totp_secret: string | null; locked: boolean; last_step: number | null }
export type BreakGlass = { ok: true; staffId: string; sid: string } | { ok: false; message: string };
export async function breakGlassSignIn(password: string, code: string): Promise<BreakGlass> {
  if (await hubReachable()) return { ok: false, message: 'The hub is working. Sign in there.' };
  const a = await rpc<LocalAdmin>('local_admin_read');
  if (!a.enabled) return { ok: false, message: 'This sign-in is not set up.' };
  if (a.locked) return { ok: false, message: 'Too many tries. Wait 15 minutes.' };
  const step = a.totp_secret ? acceptedStep(a.totp_secret, code.replace(/\s/g, '')) : null;
  const good = passwordOk(password, a.password_hash) && step !== null;
  const sid = `bg-${randomBytes(12).toString('base64url')}`;
  try {
    const r = await rpc<{ ok: boolean; staff_id?: string }>('local_admin_result', { p_ok: good, p_sid: sid, p_step: step });
    if (!r.ok || !r.staff_id) return { ok: false, message: 'The password or the code is not right.' };
    return { ok: true, staffId: r.staff_id, sid };
  } catch { return { ok: false, message: 'The password or the code is not right.' }; }
}
