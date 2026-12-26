import 'server-only';
import { earnedPages } from '@almash/kit/seo';
import { kindOf, REGIONS } from '@/features/supply/words';
import { rpc } from '@/lib/db/repo';
import { smallRental } from '@/lib/offer';
import { BOOOK } from '@/lib/seo-grid/defs';
import { resolve } from '@/lib/seo-grid/engine';
import { twinNow } from './one-page';
import { seoPage } from './public';
import { businessPage, findList } from './supply';

/** Pages people found in search (almash REQ-112, app.seo_earned): the gate that keeps weak pages out of search never hides them. */
export const earned = earnedPages({ load: () => rpc<string[]>('seo_earned_paths') });

const GRID = /^\/(stays|boats|cars|car-models|chauffeur|host|compare|for|in)\//;
/** The page still answers at this address by itself: none that is gone, moved, answered by another page or written another way. */
async function stands(path: string): Promise<boolean> {
  if (GRID.test(path)) {   // one that is in search by its own strength is in the grid's sitemaps already
    const r = resolve(BOOOK, path); return !!r && !r.index && r.page.canonical === path && !(await twinNow(path)); }
  const [root, a = '', b, c, ...rest] = path.slice(1).split('/');
  if (rest.length) return false;
  if (root === 'rentals') { const p = smallRental(path) ? await seoPage(a, c ? b! : null, c ?? b ?? '') : null; return p?.path === path; }
  if (root !== 'find') return false;   // every other page has no gate: the sitemap has it already
  if (a === 'b') return !c && !!(await businessPage(b ?? ''))?.items.length;
  const kind = kindOf(a), region = b?.toUpperCase();
  return !!kind && !!region && b === b!.toLowerCase() && !!REGIONS[region] && (await findList({ kind, region, town: c, page: 1 })).total > 0;
}
/** The found pages for the sitemap, the most found first. */
export async function earnedUrls(): Promise<string[]> {
  const list = (await earned.list()).filter((p) => GRID.test(p) || /^\/(rentals|find)\//.test(p)).slice(0, 1000), out: string[] = [];
  for (let i = 0; i < list.length; i += 20) {   // twenty at a time: the database serves people too
    const part = list.slice(i, i + 20), ok = await Promise.all(part.map((p) => stands(p).catch(() => false)));
    out.push(...part.filter((_, n) => ok[n]));
  }
  return out;
}
