import 'server-only';
import { twinOf } from '@/lib/seo-grid/twins';
import { cached } from './page-cache';
import { gatedPages } from './public';
import { supplyPages } from './supply';

// One page a query: the list of pages with real listings or businesses that search engines are offered now, and whether one of them
// takes the place of a grid page. With the database away nothing is taken over: the grid page stands.
const real = (): Promise<Set<string>> => cached('real-pages', async () => new Set([...await supplyPages(), ...await gatedPages()].map((p) => p.path))).catch(() => new Set<string>());

export async function twinNow(path: string): Promise<string | null> {
  const twin = twinOf(path);
  return twin && (await real()).has(twin) ? twin : null;
}
/** Of these grid addresses, the ones that are still their own page: for the sitemaps and IndexNow. */
export async function ownPages(paths: string[]): Promise<string[]> {
  const have = await real();
  return paths.filter((p) => { const twin = twinOf(p); return !twin || !have.has(twin); });
}
