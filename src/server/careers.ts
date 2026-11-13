import 'server-only';
import { env } from './env';

// Careers sync (the fixed feed contract): this page shows only Boook's open roles, read from the central feed
// GET https://almash.ca/api/careers/roles?business=boook (CAREERS_FEED_URL overrides the host), kept for 10 minutes.
// Every Apply button opens the role's apply_url on almash.ca. No applicant data is stored here. When the feed cannot be
// read the page links to the central careers page.
export interface Role { id: string; title: string; summary: string; type: string | null; location: string | null; applyUrl: string }
export const CENTRAL = 'https://almash.ca/careers';
const KEEP_MS = 10 * 60_000;
let kept: { at: number; roles: Role[] } | null = null;

/** Only an https link on almash.ca (or the feed's own host when it is overridden) is used as an Apply link. */
function safeApply(raw: string, feedHost: string): string | null {
  try { const u = new URL(raw, CENTRAL); return (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') && (u.hostname === 'almash.ca' || u.hostname.endsWith('.almash.ca') || u.host === feedHost) ? u.toString() : null; } catch { return null; }
}
export async function openRoles(): Promise<{ roles: Role[]; live: boolean }> {
  if (kept && Date.now() - kept.at < KEEP_MS) return { roles: kept.roles, live: true };
  const host = (env('CAREERS_FEED_URL') ?? 'https://almash.ca').replace(/\/$/, '');
  try {
    const feedHost = new URL(host).host;
    const r = await fetch(`${host}/api/careers/roles?business=boook`, { signal: AbortSignal.timeout(3000), headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error('feed');
    const body = (await r.json()) as { roles?: unknown };
    const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
    const roles = (Array.isArray(body.roles) ? body.roles : []).slice(0, 50).map((x) => x as Record<string, unknown>)
      .filter((x) => /^[A-Za-z0-9_-]{1,64}$/.test(str(x.id, 64)) && str(x.title, 120) && (!x.business || x.business === 'boook'))
      .flatMap((x) => { const applyUrl = safeApply(str(x.apply_url, 500), feedHost); return applyUrl ? [{ id: str(x.id, 64), title: str(x.title, 120), summary: str(x.summary, 600), type: str(x.type, 60) || null, location: str(x.location, 80) || null, applyUrl }] : []; });
    kept = { at: Date.now(), roles };
    return { roles, live: true };
  } catch { return { roles: kept?.roles ?? [], live: false }; }
}
