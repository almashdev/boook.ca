import { urlset, type SitemapUrl } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { promoted, smallRental } from '@/lib/offer';
import { catalogue, gatedPages, sitemapPages } from '@/server/public';
import { earnedUrls } from '@/server/earned';
import { guarded } from '@/lib/sitemap-guard';
import { supplyPages } from '@/server/supply';
import { publishedNotes } from '@/server/notes';
import { NOTES_PATH } from '@/features/notes/config';

export const dynamic = 'force-dynamic';
// Only indexable, canonical pages: the fixed pages, real listings and place pages that pass the quality gate. Sample
// listings, private pages and pages below the gate are never listed. lastmod only where the page has its own date.
const FIXED = ['/', '/book', '/cars-for-rent', '/owners', '/list-your-property', '/owners/guide', '/partners', '/partners/guide', '/find', '/post-a-listing', '/rewards', '/about', '/faq', '/how-it-works', '/cancellation-policy', '/guides', '/guides/boat-and-jet-ski-licence-ontario', '/guides/toronto-short-term-rental-rules', '/guide', '/contact', '/careers', '/terms', '/privacy'];
export const GET = (): Promise<Response> => guarded(async () => {
  const [listed, gated, notes, supply, all, found] = await Promise.all([sitemapPages().catch(() => []), gatedPages().catch(() => []), publishedNotes(), supplyPages().catch(() => []), catalogue().catch(() => []), earnedUrls().catch(() => [])]);
  // a club table, an event or a villa keeps its page; it is no longer offered to search engines (lib/offer.ts)
  const quiet = new Set(all.filter((l) => !promoted(l)).map((l) => `/book/${l.slug}`)), pages = listed.filter((p) => !quiet.has(p.path) && (!p.path.startsWith('/rentals/') || smallRental(p.path)));
  const noteUrls: SitemapUrl[] = notes.length ? [{ path: NOTES_PATH, lastmod: notes[0]!.updatedAt }, ...notes.map((n) => ({ path: `${NOTES_PATH}/${n.slug}`, lastmod: n.updatedAt }))] : [];
  const urls: SitemapUrl[] = [...FIXED.map((path) => ({ path })), ...(gated.length ? [{ path: '/rentals' }] : []), ...pages.map((p) => ({ path: p.path, lastmod: p.lastmod })), ...noteUrls, ...supply];
  // a weak page people found in search stays in it: listed here, once
  const have = new Set(urls.map((u) => u.path));
  urls.push(...found.filter((p) => !have.has(p)).map((path) => ({ path })));
  return new Response(urlset(ORIGIN, urls), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap.xml');
