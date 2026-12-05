import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { meta } from '@/features/seo/meta';
import { resolve, type Resolved } from './engine.ts';
import { BOOOK } from './defs.ts';

/** Shared by the route trees: an unknown or invalid address answers 404; a page outside the core scope is served noindex, follow. */
export const resolveFor = (root: string, parts: string[]): Resolved | null => resolve(BOOOK, `/${root}/${parts.join('/')}`);
export const pageFor = (root: string, parts: string[]): Resolved => resolveFor(root, parts) ?? notFound();
export const metaFor = (root: string, parts: string[]): Metadata => {
  const r = resolveFor(root, parts);
  return r ? meta({ title: r.page.title, path: r.page.canonical, description: r.page.description, noindex: !r.index }) : { title: 'Page not found', robots: { index: false, follow: false } };
};
