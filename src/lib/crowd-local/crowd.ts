// Keeps the site quick while a scraper walks the search pages (Dec 24: 22 pages a second of /boats from programs that call
// themselves browsers; every other visitor waited up to 26 seconds). Pure code: the proxy asks it before a page is built.
// To move to the kit's security module (almash docs/handoff/SHARED_TODO.md).
//
// Who is slowed down, and only on page addresses:
//   - one address that opens more than PER_ADDRESS pages in a minute (a person reads a few; an office behind one address, and the
//     pages a browser loads ahead, stay far below);
//   - visitors that say they are a browser but do not act like one (no Sec-Fetch-Dest header, which every current browser sends
//     with each page, and no cookie): together at most UNPROVEN_A_SECOND pages a second. An old browser meets the wait page once:
//     it sets a cookie that names nobody and opens the page again by itself.
// A crawler that says it is one is never slowed here (owner: no crawler is restricted), whatever its name: a list of names
// turned Brave's crawler away until Jan 1. Nor is our own phone app. The answer is a small 429 page, which costs almost nothing.
export const PER_ADDRESS = 300, UNPROVEN_A_SECOND = 4, UNPROVEN_BURST = 40, MAX_ADDRESSES = 20_000, RETRY_AFTER_S = 60;
export interface Visit { address: string | null; crawler: boolean; browser: boolean; secFetch: boolean; cookie: boolean; now: number }
export type Verdict = 'pass' | 'address' | 'unproven';

export function createCrowd() {
  let minute = 0, seen = new Map<string, number>(), tokens = UNPROVEN_BURST, filled = 0;
  return function crowd(v: Visit): Verdict {
    if (v.crawler) return 'pass';
    const m = Math.floor(v.now / 60_000);
    if (m !== minute) { minute = m; seen = new Map(); }
    if (v.address) {
      const n = (seen.get(v.address) ?? 0) + 1;
      if (n > 1 || seen.size < MAX_ADDRESSES) seen.set(v.address, n);   // bounded: a flood of addresses never fills the memory
      if (n > PER_ADDRESS) return 'address';
    }
    if (!v.browser || v.secFetch || v.cookie) return 'pass';
    tokens = Math.min(UNPROVEN_BURST, tokens + (Math.max(0, v.now - filled) / 1000) * UNPROVEN_A_SECOND); filled = v.now;
    if (tokens < 1) return 'unproven';
    tokens--; return 'pass';
  };
}
export const WAIT_PAGE = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>One moment | BOOOK</title><body style="font:18px/1.5 system-ui;padding:3rem 1.5rem;max-width:32rem;margin:auto"><h1>One moment</h1><p>Many pages are being opened at once. This page opens again by itself.</p><p><a href="">Open it now</a></p></body></html>';
export const waitHeaders = (v: Verdict): Record<string, string> => ({ 'retry-after': String(RETRY_AFTER_S), 'cache-control': 'no-store', 'content-type': 'text/html; charset=utf-8', refresh: v === 'unproven' ? '2' : String(RETRY_AFTER_S),
  ...(v === 'unproven' ? { 'set-cookie': 'boook_seen=1; Path=/; Max-Age=86400; Secure; HttpOnly; SameSite=Lax' } : {}) });
/** The big page trees built on demand: only these are counted, so a person's account, a booking or a form is never slowed. */
export const GRID_PAGE = /^\/(stays|boats|cars|car-models|chauffeur|tickets|manage|host|compare|for|in|q|rentals|find|book)(\/|$)/;
