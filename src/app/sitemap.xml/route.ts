import { urlset, type SitemapUrl } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { gatedPages, sitemapPages } from '@/server/public';
import { guarded } from '@/lib/sitemap-guard';

export const dynamic = 'force-dynamic';
// Only indexable, canonical pages: the fixed pages, real listings and place pages that pass the quality gate. Sample
// listings, private pages and pages below the gate are never listed. lastmod only where the page has its own date.
const FIXED = ['/', '/book', '/owners', '/list-your-property', '/owners/guide', '/partners', '/partners/guide', '/rewards', '/about', '/faq', '/how-it-works', '/cancellation-policy', '/guides', '/guide', '/contact', '/careers', '/terms', '/privacy'];
export const GET = (): Promise<Response> => guarded(async () => {
  const [pages, gated] = await Promise.all([sitemapPages().catch(() => []), gatedPages().catch(() => [])]);
  const urls: SitemapUrl[] = [...FIXED.map((path) => ({ path })), ...(gated.length ? [{ path: '/rentals' }] : []), ...pages.map((p) => ({ path: p.path, lastmod: p.lastmod }))];
  return new Response(urlset(ORIGIN, urls), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap.xml');
