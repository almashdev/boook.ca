import type { Metadata } from 'next';
import { GridView } from '@/features/seo/GridPage';
import { LocalNear } from '@/features/supply/LocalNear';
import { bookHref } from '@/lib/offer';
import { placeOf } from '@/lib/seo-grid/places';
import { metaFor, pageFor } from '@/lib/seo-grid/routes';

// REQ-071: /boats/<...> pages are built on demand from src/lib/seo-grid; an unknown combination answers 404.
type Props = { params: Promise<{ slug: string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return metaFor('boats', (await params).slug); }
export default async function Page({ params }: Props) {
  const { page } = pageFor('boats', (await params).slug);
  const jet = page.path.startsWith('/boats/jet-ski');
  return <GridView page={jet ? { ...page, cta: { label: 'See jet skis', href: bookHref('jet_ski') } } : page}><LocalNear kinds={[jet ? 'jet_ski' : 'boat']} place={placeOf(page.path)} size={6} /></GridView>;
}
