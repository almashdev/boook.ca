import type { Metadata } from 'next';
import { ogUrl, pageMeta, type MetaInput } from '@almash/kit/seo';
import { SITE } from '@/lib/site-seo';

/** Page metadata from the one SEO configuration: canonical without query, Open Graph, Twitter, the /og share image. */
export function meta(o: Omit<MetaInput, 'image'> & { share?: string }): Metadata {
  const suffix = SITE.titleSuffix ?? '';
  const rawTitle = o.rawTitle || o.title.length + suffix.length > 60;
  return pageMeta(SITE, { ...o, rawTitle, image: ogUrl(SITE, { title: o.share ?? o.title }) }) as Metadata;
}
