// Who is calling, read the same way everywhere (security audit docs/security/audit-2026-11.md). Pure functions, so the
// unit test runs them and the forms, sign-in, app and signing paths cannot drift apart.

/**
 * The caller's network address, for rate limits, the bot check and the signing record (checklist 11). Only two headers
 * are believed, both set by our own front door (infra/site.caddy): CF-Connecting-IP, which Caddy removes from any
 * request that did not come from a Cloudflare address, and X-Real-IP, which Caddy writes from the connection itself.
 * The forwarded-for list is never read: its left side is whatever the caller typed.
 */
const IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]{2,45})$/i;
export function clientIpFrom(get: (name: string) => string | null | undefined): string | null {
  for (const name of ['cf-connecting-ip', 'x-real-ip']) {
    const v = (get(name) ?? '').trim();
    if (v && v.length <= 45 && IP.test(v)) return v;
  }
  return null;
}

/** The address a rate limit counts: on the live site a request without one shares a single bucket, so limits never fail open. */
export const rateAddress = (ip: string | null, live: boolean): string | null => ip ?? (live ? '0.0.0.0' : null);
