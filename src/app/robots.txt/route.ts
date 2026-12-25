import { robotsTxt } from '@almash/kit/seo';
import { ORIGIN, PRIVATE_PATHS } from '@/lib/site-seo';

export const dynamic = 'force-dynamic';
export function GET(): Response {
  const closed = process.env.APP_ENV === 'staging';
  return new Response(robotsTxt({ origin: ORIGIN, privatePaths: [...PRIVATE_PATHS, '/book/*?', '/book?*&', '/rentals/*?'], sitemaps: ['/sitemap.xml', '/sitemap-grid.xml'], closed }),
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
