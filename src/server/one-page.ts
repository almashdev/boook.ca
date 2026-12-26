import 'server-only';
import { twinOf } from '@/lib/seo-grid/twins';
import { gatedPages } from './public';

/** The page with our own places for the same words as this grid page ("lofts for rent in Toronto"), when we have some there now: the
 * grid page links to it. Both are offered to search (almash REQ-134). With the database away there is no link. */
export async function twinNow(path: string): Promise<string | null> {
  const twin = twinOf(path);
  return twin && (await gatedPages().catch(() => [])).some((p) => p.path === twin) ? twin : null;
}
