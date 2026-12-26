import { fileResponse, sitemapLane } from '@almash/kit/seo';
import { BOOOK } from '@/lib/seo-grid/defs';
import { gridParts } from '@/lib/seo-grid/engine';
import { ORIGIN } from '@/lib/site-seo';
import { guarded } from '@/lib/sitemap-guard';

// One file of the grid, worked out from its number (almash REQ-134). At most two are made at once: people waiting for a page go first.
export const dynamic = 'force-dynamic';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> => guarded(async () => {
  const { file } = await params;
  return sitemapLane(() => fileResponse(ORIGIN, gridParts(BOOOK), file));
}, '/sitemaps');
