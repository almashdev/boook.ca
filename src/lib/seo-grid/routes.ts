import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { meta } from '@/features/seo/meta';
import { origin } from '@/server/env';
import { earned } from '@/server/earned';
import { twinNow } from '@/server/one-page';
import { BOOOK } from './defs.ts';
import { clip, resolve, type Resolved } from './engine.ts';
import { HUBS } from './hubs.ts';
import { movedTo } from './retired.ts';

/** Shared by the route trees: an address with no page goes to the page that took over, or answers 404; a page outside the core scope is served noindex, follow. */
export const pageFor = (root: string, parts: string[]): Resolved => {
  const path = `/${root}/${parts.join('/')}`, r = resolve(BOOOK, path);
  if (r) return r;
  const to = movedTo(path);
  if (to) permanentRedirect(to);
  return notFound();
};
export const metaFor = async (root: string, parts: string[]): Promise<Metadata> => {
  const r = resolve(BOOOK, `/${root}/${parts.join('/')}`);
  if (!r) return { title: 'Page not found', robots: { index: false, follow: false } };
  const path = `/${root}/${parts.join('/')}`, own = !r.index && r.page.canonical === path && await earned.has(path);   // a weak page people found stays in search
  const twin = await twinNow(r.page.canonical);   // a page with real businesses or listings has the same words: that one is in search
  return meta({ title: r.page.title, path: r.page.canonical, description: r.page.description, noindex: !(r.index || own) || !!twin });
};
export const hubMeta = (root: string): Metadata => { const h = HUBS[root]!; return meta({ title: h.title, path: `/${root}`, description: clip(h.intro, 160) }); };
/** A whole tree of pages Boook no longer has (/tickets, /manage): each address answers one permanent redirect. */
export const goneTree = (root: string, otherwise: string) => async (_req: Request, { params }: { params: Promise<{ slug?: string[] }> }): Promise<Response> =>
  new Response(null, { status: 308, headers: { location: origin() + (movedTo(['', root, ...((await params).slug ?? [])].join('/')) ?? otherwise), 'cache-control': 'public, max-age=86400' } });
