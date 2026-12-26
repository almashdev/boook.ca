import { indexResponse, sitemapLane } from '@almash/kit/seo';
import { BOOOK } from '@/lib/seo-grid/defs';
import { gridParts } from '@/lib/seo-grid/engine';
import { ORIGIN } from '@/lib/site-seo';
import { guarded } from '@/lib/sitemap-guard';

// Every page of the SEO grid (almash REQ-134) as files of 50,000 addresses, the strongest first. Computed when asked for; nothing is stored.
export const dynamic = 'force-dynamic';
export const GET = (): Promise<Response> => guarded(async () => sitemapLane(() => indexResponse(ORIGIN, gridParts(BOOOK))), '/sitemap-grid.xml');
