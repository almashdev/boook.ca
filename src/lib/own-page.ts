/** Did a browser send this request from a page of this site? Its Origin names the host the visitor used (behind Caddy: X-Forwarded-Host). */
export function fromOwnPage(h: Headers): boolean {
  const host = h.get('x-forwarded-host') ?? h.get('host');
  try { return !!host && new URL(h.get('origin') ?? '').host === host; } catch { return false; }
}
