import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { meta } from '@/features/seo/meta';
import { origin } from '@/server/env';
import { BOOOK } from './defs.ts';
import { clip, resolve, type Resolved } from './engine.ts';
import { HUBS } from './hubs.ts';
import { movedTo } from './retired.ts';

/** Shared by the route trees: every page is offered to search (almash REQ-134). Another way of writing an address, and an address
 * with no page any more, moves to the page that answers it; an unknown one answers 404. */
export const pageFor = (root: string, parts: string[]): Resolved => {
  const path = `/${root}/${parts.join('/')}`, r = resolve(BOOOK, path), to = r ? r.moved : movedTo(path);
  if (to) permanentRedirect(to);
  return r ?? notFound();
};
export const metaFor = async (root: string, parts: string[]): Promise<Metadata> => {
  const r = resolve(BOOOK, `/${root}/${parts.join('/')}`);
  return r ? meta({ title: r.page.title, path: r.page.canonical, description: r.page.description }) : { title: 'Page not found', robots: { index: false, follow: false } };
};
export const hubMeta = (root: string): Metadata => { const h = HUBS[root]!; return meta({ title: h.title, path: `/${root}`, description: clip(h.intro, 160) }); };
/** A whole tree of pages Boook no longer has (/tickets, /manage): each address answers one permanent redirect. */
export const goneTree = (root: string, otherwise: string) => async (_req: Request, { params }: { params: Promise<{ slug?: string[] }> }): Promise<Response> =>
  new Response(null, { status: 308, headers: { location: origin() + (movedTo(['', root, ...((await params).slug ?? [])].join('/')) ?? otherwise), 'cache-control': 'public, max-age=86400' } });
