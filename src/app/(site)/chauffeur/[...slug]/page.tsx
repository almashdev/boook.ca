import type { Metadata } from 'next';
import { GridView } from '@/features/seo/GridPage';
import { LocalNear } from '@/features/supply/LocalNear';
import { placeOf } from '@/lib/seo-grid/places';
import { metaFor, pageFor } from '@/lib/seo-grid/routes';

// REQ-071: /chauffeur/<...> pages are built on demand from src/lib/seo-grid; an unknown combination answers 404.
type Props = { params: Promise<{ slug: string[] }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return metaFor('chauffeur', (await params).slug); }
export default async function Page({ params }: Props) {
  const { page } = pageFor('chauffeur', (await params).slug);
  return <GridView page={page}><LocalNear kinds={['chauffeur']} place={placeOf(page.path)} size={6} /></GridView>;
}
