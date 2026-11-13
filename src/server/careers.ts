import 'server-only';
import { env } from './env';

// Careers sync: this page shows only Boook's open roles, read from the hub's public role feed, and every Apply button
// opens the central Almash application with the role chosen. No applicant data is stored here.
export interface Role { id: string; title: string; summary: string; type: string | null; location: string | null }
export const CENTRAL = 'https://almash.ca/careers';
let kept: { at: number; roles: Role[] } | null = null;
export async function openRoles(): Promise<{ roles: Role[]; live: boolean }> {
  if (kept && Date.now() - kept.at < 5 * 60_000) return { roles: kept.roles, live: true };
  const hub = env('HUB_PUBLIC_URL');
  if (!hub) return { roles: [], live: false };
  try {
    const r = await fetch(`${hub.replace(/\/$/, '')}/api/public/roles?biz=boook`, { signal: AbortSignal.timeout(3000), headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error('feed');
    const body = (await r.json()) as { roles?: unknown };
    const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
    const roles = (Array.isArray(body.roles) ? body.roles : []).slice(0, 50).map((x) => x as Record<string, unknown>)
      .filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(str(x.id, 64)) && str(x.title, 120))
      .map((x) => ({ id: str(x.id, 64), title: str(x.title, 120), summary: str(x.summary, 600), type: str(x.type, 60) || null, location: str(x.location, 80) || null }));
    kept = { at: Date.now(), roles };
    return { roles, live: true };
  } catch { return { roles: kept?.roles ?? [], live: false }; }
}
export const applyUrl = (roleId: string) => `${CENTRAL}/apply?biz=boook&role=${encodeURIComponent(roleId)}`;
