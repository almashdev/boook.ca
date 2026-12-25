import { urlset } from '@almash/kit/seo';
import { BOOOK } from '@/lib/seo-grid/defs';
import { CORE_FILE, coreBases, coreCount, corePlaces, coreUrl } from '@/lib/seo-grid/engine';
import { ORIGIN } from '@/lib/site-seo';
import { guarded } from '@/lib/sitemap-guard';
import { ownPages } from '@/server/one-page';

// Left out: a grid page whose words are answered by a page with real listings or businesses (server/one-page.ts).
// REQ-071: one file of the grid's core, decoded from its number (place-major, 50,000 addresses a file).
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-05';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> => guarded(async () => {
  const name = (await params).file; const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  if (name === 'hubs.xml') return new Response(urlset(ORIGIN, [...corePlaces().map((p) => ({ path: `/in/${p.slug}`, lastmod: EPOCH })), ...['/stays', '/boats', '/cars', '/car-models', '/chauffeur', '/host', '/compare', '/for', '/in'].map((path) => ({ path, lastmod: EPOCH })), ...(await ownPages(coreBases(BOOOK))).map((path) => ({ path, lastmod: EPOCH }))]), { headers });
  const m = /^core-(\d{1,6})\.xml$/.exec(name); const n = m ? Number(m[1]) : 0; const total = coreCount(BOOOK);
  if (!n || (n - 1) * CORE_FILE >= total) return new Response('Not found', { status: 404 });
  const from = (n - 1) * CORE_FILE; const to = Math.min(from + CORE_FILE, total);
  return new Response(urlset(ORIGIN, (await ownPages(Array.from({ length: to - from }, (_, i) => coreUrl(BOOOK, from + i)))).map((path) => ({ path, lastmod: EPOCH }))), { headers });
}, '/sitemaps');
