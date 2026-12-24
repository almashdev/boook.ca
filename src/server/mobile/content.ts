import 'server-only';
import { origin } from '../env';
import { cleanPath, htmlToDoc, MAX_HTML, tierLabel, type PageDoc } from '@/features/mobile/blocks';
import { settings } from '../public';
import { fail, json, type Handler } from './kit';

// Native API handlers for the content slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/content.ts.
// GET /content/page?path=/x reads the site's own server-rendered page (own origin only, path from an allow-list) and returns blocks.
const TTL = 5 * 60_000;
const MAX_CACHE = 300;
const cache = new Map<string, { at: number; doc: PageDoc }>();

async function readCapped(res: Response): Promise<string | null> {
  const reader = res.body?.getReader();
  if (!reader) return null;
  const dec = new TextDecoder(); let out = '', n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > MAX_HTML) { await reader.cancel().catch(() => {}); return out + dec.decode(); }
    out += dec.decode(value, { stream: true });
  }
  return out;
}

/** Fetches one allowed path from this site; follows at most three redirects, each re-checked against the allow-list. */
async function load(path: string): Promise<{ html: string; path: string } | 'missing' | 'failed'> {
  const base = origin();
  let p = path;
  for (let hop = 0; hop < 4; hop++) {
    let res: Response;
    try { res = await fetch(`${base}${p}`, { redirect: 'manual', headers: { accept: 'text/html', 'user-agent': 'BOOOK-App/1' }, signal: AbortSignal.timeout(8000), cache: 'no-store' }); }
    catch { return 'failed'; }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      let next: string | null = null;
      try { const u = loc ? new URL(loc, `${base}${p}`) : null; next = u && u.origin === base ? cleanPath(u.pathname) : null; } catch { next = null; }
      if (!next) return 'missing';
      p = next; continue;
    }
    if (res.status === 404 || res.status === 410) return 'missing';
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) return 'failed';
    const html = await readCapped(res);
    return html ? { html, path: p } : 'failed';
  }
  return 'failed';
}

export const HANDLERS: Record<string, Handler> = {
  'GET /content/page': async ({ url }) => {
    const path = cleanPath(url.searchParams.get('path') ?? '/');
    if (!path) return fail('not_found', 'This page is not available in the app.', 404);
    const hit = cache.get(path);
    if (hit && Date.now() - hit.at < TTL) return json({ ok: true, data: hit.doc });
    const r = await load(path);
    if (r === 'missing') return fail('not_found', 'This page is not available.', 404);
    if (r === 'failed') return fail('refused', 'This page could not load. Try again.', 502);
    const doc = htmlToDoc(r.html, r.path, origin());
    // The calculator section is interactive on the site: the app draws it natively, with the fee bands and slider defaults from settings.
    if (doc.blocks.some((b) => b.type === 'widget')) {
      const s = await settings();
      const tiers = (s.fee_tiers.length ? s.fee_tiers : [{ from: 1, to: 1, pct: 35 }, { from: 2, to: 3, pct: 28 }, { from: 4, to: 6, pct: 22 }, { from: 7, to: 10, pct: 18 }, { from: 11, to: null, pct: 15 }]).map((t) => ({ label: tierLabel(t), pct: t.pct / 100 }));
      for (const b of doc.blocks) if (b.type === 'widget') b.data = { tiers, property: s.calculator.property, vehicle: s.calculator.vehicle, cleaning_to: s.owner_cleaning_fee_to };
    }
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(path, { at: Date.now(), doc });
    return json({ ok: true, data: doc });
  }
};
