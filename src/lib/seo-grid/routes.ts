import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { redirectIfRetired } from '@almash/kit/src/seo/removed-pages-next.ts';
import { retiredSlug } from './retired.ts';
import { meta } from '@/features/seo/meta';
import { resolve, widerPath, type Resolved } from './engine.ts';
import { BOOOK } from './defs.ts';

/** Shared by the route trees: an unknown or invalid address answers 404; a page outside the core scope is served noindex, follow. */
export const resolveFor = (root: string, parts: string[]): Resolved | null => resolve(BOOOK, `/${root}/${parts.join('/')}`);
export const pageFor = (root: string, parts: string[]): Resolved => {
  const r = resolveFor(root, parts);
  if (r) return r;
  const wider = widerPath(BOOOK, `/${root}/${parts.join('/')}`);
  if (wider && resolve(BOOOK, wider)) permanentRedirect(wider);
  redirectIfRetired(`/${root}/${parts.join('/')}`, retiredSlug);
  return notFound();
};
export const metaFor = (root: string, parts: string[]): Metadata => {
  const r = resolveFor(root, parts);
  return r ? meta({ title: r.page.title, path: r.page.canonical, description: r.page.description, noindex: !r.index }) : { title: 'Page not found', robots: { index: false, follow: false } };
};
