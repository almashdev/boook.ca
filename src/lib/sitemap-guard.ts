// A sitemap that cannot be made answers 503 with Retry-After, never a 500 (a crawler slows down and
// comes back; a 500 counts against the crawl rate), says why in x-boook-reason, and logs the file and the reason on the
// server and in the site's errors.

/** Why a sitemap could not be made, in one word: timeout, database or error. */
export function busyReason(e: unknown): 'timeout' | 'database' | 'error' {
  const x = e as { message?: unknown; code?: unknown } | null;
  const m = String(x?.message ?? e ?? '');
  if (x?.code === '57014' || /statement timeout|canceling statement|gave up|timed? ?out|did not answer in time/i.test(m)) return 'timeout';
  if (typeof x?.code === 'string' && /^([0-9A-Z]{5}|PGRST\d+)$/.test(x.code)) return 'database';
  return 'error';
}
export function busyXml(retryAfter = 120, reason?: string): Response {
  return new Response('Busy, try again shortly', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': String(retryAfter), ...(reason ? { 'x-boook-reason': reason } : {}) } });
}
type Log = (row: { kind: 'server'; path: string; message: string }) => Promise<unknown>;
const siteErrorLog: Log = async (p) => (await import('@/lib/db/repo')).rpc('site_error_log', { p });
export async function guarded(make: () => Promise<Response>, path = '/sitemap.xml', log: Log = siteErrorLog): Promise<Response> {
  try { return await make(); } catch (e) {
    const reason = busyReason(e);
    const message = `GET sitemap ${path}: ${reason}: ${String((e as Error)?.message ?? e)}`.replace(/\s+/g, ' ').slice(0, 300);
    console.error(message);
    // REQ-148: the failing file and its reason are kept in the site's errors (0057), not only in the server log
    await log({ kind: 'server', path: path.slice(0, 200), message }).catch(() => {});
    return busyXml(120, reason);
  }
}
