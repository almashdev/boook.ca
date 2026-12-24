import { urlset, type SitemapUrl } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { gatedPages, sitemapPages } from '@/server/public';
import { guarded } from '@/lib/sitemap-guard';
import { supplyPages } from '@/server/supply';
import { publishedNotes } from '@/server/notes';
import { NOTES_PATH } from '@/features/notes/config';

export const dynamic = 'force-dynamic';
// Only indexable, canonical pages: the fixed pages, real listings and place pages that pass the quality gate. Sample
// listings, private pages and pages below the gate are never listed. lastmod only where the page has its own date.
const FIXED = ['/', '/book', '/cars-for-rent', '/owners', '/list-your-property', '/owners/guide', '/partners', '/partners/guide', '/find', '/post-a-listing', '/rewards', '/about', '/faq', '/how-it-works', '/cancellation-policy', '/guides', '/guide', '/contact', '/careers', '/terms', '/privacy'];
export const GET = (): Promise<Response> => guarded(async () => {
  const [pages, gated, notes, supply] = await Promise.all([sitemapPages().catch(() => []), gatedPages().catch(() => []), publishedNotes(), supplyPages().catch(() => [])]);
  const noteUrls: SitemapUrl[] = notes.length ? [{ path: NOTES_PATH, lastmod: notes[0]!.updatedAt }, ...notes.map((n) => ({ path: `${NOTES_PATH}/${n.slug}`, lastmod: n.updatedAt }))] : [];
  const urls: SitemapUrl[] = [...FIXED.map((path) => ({ path })), ...(gated.length ? [{ path: '/rentals' }] : []), ...pages.map((p) => ({ path: p.path, lastmod: p.lastmod })), ...noteUrls,
    ...(supply.length ? ['stays', 'boats', 'jet-skis', 'chauffeurs'].filter((k) => supply.some((x) => x.path.startsWith(`/find/${k}/`))).map((k) => ({ path: `/find/${k}` })) : []), ...supply];
  return new Response(urlset(ORIGIN, urls), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap.xml');
