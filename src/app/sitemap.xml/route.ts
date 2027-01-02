import { urlset, type SitemapUrl } from '@almash/kit/seo';
import { ORIGIN } from '@/lib/site-seo';
import { promoted, smallRental } from '@/lib/offer';
import { catalogue, giftsOnSale, sitemapPages } from '@/server/public';
import { guarded } from '@/lib/sitemap-guard';
import { answerPaths } from '@almash/kit/answers';
import { answers } from '@/server/answers';
import { supplyPages } from '@/server/supply';
import { publishedNotes } from '@/server/notes';
import { NOTES_PATH } from '@/features/notes/config';

export const dynamic = 'force-dynamic';
// Every page a person can open (almash REQ-134): the fixed pages, each real listing, each place page and each local business.
// Sample listings and private pages are never listed. lastmod only where the page has its own date.
const FIXED = ['/', '/book', '/pick', '/services', '/cars-for-rent', '/owners', '/list-your-property', '/owners/guide', '/partners', '/partners/guide', '/find', '/rentals', '/post-a-listing', '/rewards', '/about', '/faq', '/how-it-works', '/cancellation-policy', '/guides', '/guides/boat-and-jet-ski-licence-ontario', '/guides/toronto-short-term-rental-rules', '/guide', '/contact', '/careers', '/terms', '/privacy'];
export const GET = (): Promise<Response> => guarded(async () => {
  const [gifts, listed, notes, supply, all, said] = await Promise.all([giftsOnSale(), sitemapPages().catch(() => []), publishedNotes(), supplyPages().catch(() => []), catalogue().catch(() => []), answers()]);
  // a club table, an event or a villa keeps its page; it is no longer offered to search engines (lib/offer.ts)
  const quiet = new Set(all.filter((l) => !promoted(l)).map((l) => `/book/${l.slug}`)), pages = listed.filter((p) => !quiet.has(p.path) && (!p.path.startsWith('/rentals/') || smallRental(p.path)));
  const noteUrls: SitemapUrl[] = [{ path: NOTES_PATH, ...(notes[0] ? { lastmod: notes[0].updatedAt } : {}) }, ...notes.map((n) => ({ path: `${NOTES_PATH}/${n.slug}`, lastmod: n.updatedAt }))];
  const urls: SitemapUrl[] = [...[...FIXED, ...(gifts ? ['/gift-cards'] : []), ...answerPaths(said)].map((path) => ({ path })), ...pages.map((p) => ({ path: p.path, lastmod: p.lastmod })), ...noteUrls, ...supply];
  return new Response(urlset(ORIGIN, urls), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap.xml');
